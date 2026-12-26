import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { boundedKey } from '../../core/common/idempotency-key';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, money, mul, Rational, round } from '../../core/money';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { AttendancePeriodsService } from '../attendance';
import { EmployeesService } from '../employees';
import { RosterService } from '../people';
import { AdjustmentsService } from './adjustments.service';
import { calculatePayslip, type ComponentDef } from './domain/engine';
import { weekParts, type WeekPart } from './domain/months';
import type { PayWeekDto, WeekDto } from './dto/claim.dto';
import { prWeeklyPay } from './entities/claim';
import {
  prAssignment,
  prComponent,
  prRun,
  prStructureLine,
} from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import { asRule, toDef } from './slip.service';
import { StructuresService } from './structures.service';

/** Held by a week being paid and by a run being prepared, so neither misses what the other is doing. */
export const WEEKLY_PAY_LOCK = sql`select pg_advisory_xact_lock(hashtext(current_schema() || ':weekly-pay'))`;

const PERCENT = 100n;

type Tally = Awaited<ReturnType<AttendancePeriodsService['between']>>;
type Line = typeof prWeeklyPay.$inferInsert;
type Skip = { employeeId: string; month: string; reason: string };

export const weeklyOut = (r: typeof prWeeklyPay.$inferSelect) => ({
  ...r,
  earnedMinor: r.earnedMinor.toString(),
  amountMinor: r.amountMinor.toString(),
});

/**
 * Wages handed over week by week to daily and hourly workers. It is money on account: the month's run stays the
 * only statutory record and takes it back as a recovery (ADR 0135).
 */
@Injectable()
export class WeeklyPayService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly settings: PayrollSettingsService,
    private readonly structures: StructuresService,
    private readonly roster: RosterService,
    private readonly attendance: AttendancePeriodsService,
    private readonly adjustments: AdjustmentsService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly employees: EmployeesService,
  ) {}

  async list(tenant: TenantContext, weekStart: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prWeeklyPay)
        .where(eq(prWeeklyPay.weekStart, weekStart))
        .orderBy(asc(prWeeklyPay.fromDate), asc(prWeeklyPay.employeeId)),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows.map((r) => ({
      ...weeklyOut(r),
      employeeName: names.get(r.employeeId) ?? '',
    }));
  }

  /** Works out a finished week. Preparing it again replaces what has not been paid. */
  async prepare(tenant: TenantContext, dto: WeekDto) {
    if (!tenant.enabledFeatures.has('attendance'))
      throw new ConflictException('Weekly pay is worked out from Attendance');
    const parts = weekParts(dto.weekStart);
    if (parts.at(-1)!.to >= (await this.clock.today(tenant)))
      throw new BadRequestException('The week has not ended yet');
    const skipped: Skip[] = [];
    const lines: Line[] = [];
    for (const part of parts)
      lines.push(...(await this.linesOf(tenant, part, dto, skipped)));
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(WEEKLY_PAY_LOCK);
        await tx
          .delete(prWeeklyPay)
          .where(
            and(
              eq(prWeeklyPay.weekStart, dto.weekStart),
              eq(prWeeklyPay.status, 'prepared'),
            ),
          );
        for (const line of lines) {
          // Days already in another week, or already paid, are not paid twice.
          const [overlap] = await tx
            .select({ id: prWeeklyPay.id })
            .from(prWeeklyPay)
            .where(
              and(
                eq(prWeeklyPay.employeeId, line.employeeId),
                ne(prWeeklyPay.status, 'reversed'),
                lte(prWeeklyPay.fromDate, line.toDate),
                gte(prWeeklyPay.toDate, line.fromDate),
              ),
            )
            .limit(1);
          if (overlap)
            skipped.push({
              employeeId: line.employeeId,
              month: line.month,
              reason: 'ALREADY_PREPARED',
            });
          else await tx.insert(prWeeklyPay).values(line);
        }
      }),
    );
    return { rows: await this.list(tenant, dto.weekStart), skipped };
  }

  private async linesOf(
    tenant: TenantContext,
    part: WeekPart,
    dto: WeekDto,
    skipped: Skip[],
  ): Promise<Line[]> {
    const roster = await this.roster.forMonth(tenant, part.month);
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const weekly = new Set(
        (
          await db
            .selectDistinct({ id: prAssignment.employeeId })
            .from(prAssignment)
            .where(eq(prAssignment.payFrequency, 'weekly'))
        ).map((r) => r.id),
      );
      const people: (NonNullable<
        Awaited<ReturnType<StructuresService['inForce']>>
      > & { employeeId: string })[] = [];
      for (const r of roster.filter((r) => weekly.has(r.employeeId))) {
        const at = await this.structures.inForce(db, r.employeeId, part.to);
        if (at?.assignment.payFrequency === 'weekly')
          people.push({ employeeId: r.employeeId, ...at });
      }
      return {
        people,
        comps: await db
          .select()
          .from(prComponent)
          .where(
            and(
              eq(prComponent.isActive, true),
              ne(prComponent.calc, 'statutory'),
            ),
          ),
        structLines: await db.select().from(prStructureLine),
        settings: await this.settings.read(db),
      };
    });
    if (!found.people.length) return [];
    const tally: Tally = await this.attendance.between(
      tenant,
      found.people.map((p) => p.employeeId),
      part.from,
      part.to,
    );
    const lines: Line[] = [];
    for (const person of found.people) {
      const own = tally.get(person.employeeId);
      if (!own) continue;
      if ('reason' in own) {
        skipped.push({
          employeeId: person.employeeId,
          month: part.month,
          reason: own.reason!,
        });
        continue;
      }
      const { assignment, values } = person;
      const inStructure = new Set(
        found.structLines
          .filter((l) => l.structureId === assignment.structureId)
          .map((l) => l.componentId),
      );
      const comps: ComponentDef[] = found.comps
        .filter((c) => inStructure.has(c.id))
        .map(toDef);
      const byId = new Map(found.comps.map((c) => [c.id, c]));
      // A flat amount is not cut by time worked, so it would be paid again every week: it waits for the month.
      // The component stays, since a formula may read it.
      const rates = new Map(
        values
          .filter((v) => byId.get(v.componentId)?.prorate)
          .map((v) => [byId.get(v.componentId)!.code, v.amountMinor]),
      );
      const slip = asRule(() =>
        calculatePayslip({
          currency: currency(assignment.currency),
          mode: found.settings.roundingMode,
          components: comps,
          fixedAmounts: rates,
          month: part.month,
          // Daily and hourly pay goes by what was worked, not by the length of the month.
          daysInMonth: roster.find((r) => r.employeeId === person.employeeId)!
            .daysInMonth,
          activeDays: roster.find((r) => r.employeeId === person.employeeId)!
            .activeDays,
          unpaidDays: 0,
          payBasis: assignment.payBasis,
          quantity: own.summary,
          rules: {},
          tds: {
            regime: 'new',
            ytdTaxableMinor: 0n,
            ytdWithheldMinor: 0n,
            monthsRemaining: 1,
          },
        }),
      );
      const amount = round(
        mul(
          money(slip.grossMinor, currency(assignment.currency)),
          new Rational(BigInt(found.settings.weeklyPayPercent), PERCENT),
        ),
        found.settings.roundingMode,
      ).minor;
      if (amount <= 0n) continue;
      lines.push({
        employeeId: person.employeeId,
        weekStart: dto.weekStart,
        month: part.month,
        fromDate: part.from,
        toDate: part.to,
        days: (own.summary.paidDayUnits / 1000).toFixed(2),
        earnedMinor: slip.grossMinor,
        amountMinor: amount,
        currency: assignment.currency,
        preparedBy: tenant.userId,
      });
    }
    return lines;
  }

  /** Pays what is prepared for a week and books each amount to be taken back from that month's pay. */
  async pay(tenant: TenantContext, dto: PayWeekDto) {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(WEEKLY_PAY_LOCK);
        const s = await this.settings.read(tx);
        if (!s.advanceLedgerId)
          throw new ConflictException(
            'Set the employee advances ledger in payroll settings first',
          );
        const rows = await tx
          .select()
          .from(prWeeklyPay)
          .where(
            and(
              eq(prWeeklyPay.weekStart, dto.weekStart),
              eq(prWeeklyPay.status, 'prepared'),
              dto.employeeIds
                ? inArray(prWeeklyPay.employeeId, dto.employeeIds)
                : undefined,
            ),
          )
          .for('update');
        if (
          s.separateApprover &&
          rows.some((r) => r.preparedBy === tenant.userId)
        )
          throw new ForbiddenException(
            'The person who prepared a week cannot pay it',
          );
        const closed = await this.closed(
          tx,
          rows.map((r) => r.month),
        );
        const skipped: Skip[] = [];
        let paid = 0;
        for (const r of rows) {
          if (closed(r.month, r.employeeId)) {
            skipped.push({
              employeeId: r.employeeId,
              month: r.month,
              reason: 'MONTH_ALREADY_PAID',
            });
            continue;
          }
          const paidOn = dto.paidOn ?? today;
          const { voucher } = await this.posting.postWithin(tx, {
            voucherTypeId: await this.accounting.journalVoucherTypeId(tx),
            voucherDate: paidOn,
            currency: r.currency,
            narration: `Wages on account ${r.fromDate} to ${r.toDate}`,
            source: { type: 'payroll.weekly', id: r.id },
            idempotencyKey: boundedKey(`payroll:weekly:${r.id}`),
            actorId: tenant.userId,
            lines: [
              {
                ledgerId: s.advanceLedgerId,
                side: 'debit',
                minor: r.amountMinor,
              },
              { ledgerId: dto.ledgerId, side: 'credit', minor: r.amountMinor },
            ],
          });
          await this.adjustments.createIn(tx, {
            employeeId: r.employeeId,
            kind: 'recovery',
            amountMinor: r.amountMinor,
            currency: r.currency,
            reason: `Wages paid ${r.fromDate} to ${r.toDate}`,
            month: r.month,
            taxable: false,
            payableLedgerId: s.advanceLedgerId,
            source: 'weekly',
            sourceId: r.id,
            createdBy: tenant.userId,
          });
          await tx
            .update(prWeeklyPay)
            .set({
              status: 'paid',
              voucherId: voucher.id,
              paidBy: tenant.userId,
              paidAt: new Date(),
            })
            .where(eq(prWeeklyPay.id, r.id));
          paid += 1;
        }
        return { paid, skipped };
      }),
    );
  }

  /** Whether a month can no longer take a recovery: its run is approved, or the person is settled in it. */
  private async closed(db: NodePgDatabase, months: string[]) {
    const runs = months.length
      ? await db
          .select()
          .from(prRun)
          .where(inArray(prRun.month, months))
          // An approval under way finishes first, and is then seen.
          .for('update')
      : [];
    return (month: string, employeeId: string) =>
      runs.some(
        (r) =>
          r.month === month &&
          r.status !== 'draft' &&
          (r.kind === 'regular' || r.employeeId === employeeId),
      );
  }
}
