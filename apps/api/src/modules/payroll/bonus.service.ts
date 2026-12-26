import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { AdjustmentsService } from './adjustments.service';
import { addMonths } from './domain/months';
import { bonusDueOn } from './domain/bonus-due';
import { bonusAccrual } from './domain/statutory';
import type { BonusDto } from './dto/claim.dto';
import {
  prAdjustment,
  prComponent,
  prPayslip,
  prRun,
  prRunLine,
} from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import type { BonusRule } from './rules/presets';
import { PayrollRulesService } from './rules.service';

const MONTHS = 12;
const WAGE_TAG = 'basic';
const SOURCE = 'bonus';

type Month = { wage: bigint; gross: bigint };

/**
 * A year's statutory bonus, worked out from the payslips that were approved, month by month under the rule
 * then in force. It is reviewed first; paying it is a `bonus` adjustment per person, once per year.
 */
@Injectable()
export class BonusService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly adjustments: AdjustmentsService,
    private readonly employees: EmployeesService,
  ) {}

  async preview(tenant: TenantContext, year: number) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.calculate(db, year),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows.map((r) => ({
      employeeId: r.employeeId,
      employeeName: names.get(r.employeeId) ?? '',
      currency: r.currency,
      months: r.months,
      earnedMinor: r.earned.toString(),
      paidMinor: r.paid.toString(),
      payableMinor: r.payable.toString(),
    }));
  }

  /** What was put into pay for a year, when its run was approved, and the date it all has to be paid by. */
  async register(tenant: TenantContext, year: number) {
    const { dueOn, rows } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const s = await this.settings.read(db);
        const first = `${year}-${String(s.fyStartMonth).padStart(2, '0')}`;
        const yearEnd = bonusDueOn(first, 0);
        const { rules } = await this.rules.inForce(
          db,
          s.rulePack,
          yearEnd,
          s.ptState,
        );
        const rows = await db
          .select({ added: prAdjustment, approvedAt: prRun.approvedAt })
          .from(prAdjustment)
          .leftJoin(prRun, eq(prRun.id, prAdjustment.appliedRunId))
          .where(this.ofYear(year, first))
          .orderBy(asc(prAdjustment.month));
        return {
          dueOn: rules.bonusPayment
            ? bonusDueOn(first, rules.bonusPayment.monthsAfterYearEnd)
            : null,
          rows,
        };
      },
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.added.employeeId),
    );
    return {
      dueOn,
      rows: rows.map(({ added, approvedAt }) => ({
        id: added.id,
        employeeName: names.get(added.employeeId) ?? '',
        currency: added.currency,
        amountMinor: added.amountMinor.toString(),
        month: added.month,
        approvedOn: approvedAt?.toISOString().slice(0, 10) ?? null,
      })),
    };
  }

  /** Bonus added by this service for the year, and bonus entered by hand in its months. */
  private ofYear(year: number, first: string) {
    return and(
      eq(prAdjustment.kind, 'bonus'),
      or(
        and(
          eq(prAdjustment.source, SOURCE),
          sql`${prAdjustment.sourceId} like ${`${year}:%`}`,
        ),
        and(
          isNull(prAdjustment.source),
          gte(prAdjustment.month, first),
          lte(prAdjustment.month, addMonths(first, MONTHS - 1)),
        ),
      ),
    );
  }

  async create(tenant: TenantContext, dto: BonusDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(current_schema() || ${`bonus:${dto.year}`}))`,
        );
        const [accrual] = await tx
          .select()
          .from(prComponent)
          .where(eq(prComponent.statutory, 'bonus'))
          .limit(1);
        const expense = dto.expenseLedgerId ?? accrual?.expenseLedgerId;
        const { netPayableLedgerId } = await this.settings.read(tx);
        if (!expense || !netPayableLedgerId)
          throw new ConflictException(
            'Choose a bonus expense ledger and set the net salary payable ledger',
          );
        const due = (await this.calculate(tx, dto.year)).filter(
          (r) =>
            r.payable > 0n &&
            (!dto.employeeIds || dto.employeeIds.includes(r.employeeId)),
        );
        let created = 0;
        for (const r of due) {
          const added = await this.adjustments.createIn(tx, {
            employeeId: r.employeeId,
            kind: 'bonus',
            amountMinor: r.payable,
            currency: currency(r.currency),
            reason: `Bonus ${dto.year}`,
            month: dto.month,
            expenseLedgerId: expense,
            payableLedgerId: netPayableLedgerId,
            source: SOURCE,
            // What was paid before is part of the id, so a later top-up is its own payment.
            sourceId: `${dto.year}:${r.employeeId}:${r.paid}`,
            createdBy: tenant.userId,
          });
          if (added) created++;
        }
        return { created };
      }),
    );
  }

  private async calculate(db: NodePgDatabase, year: number) {
    const s = await this.settings.read(db);
    const first = `${year}-${String(s.fyStartMonth).padStart(2, '0')}`;
    const last = addMonths(first, MONTHS - 1);
    const lines = await db
      .select({
        employeeId: prPayslip.employeeId,
        currency: prRun.currency,
        month: prRun.month,
        amount: prRunLine.amountMinor,
        tags: prComponent.tags,
        countsInGross: prComponent.countsInGross,
      })
      .from(prRunLine)
      .innerJoin(prPayslip, eq(prPayslip.id, prRunLine.payslipId))
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .leftJoin(prComponent, eq(prComponent.code, prRunLine.componentCode))
      .where(
        and(
          gte(prRun.month, first),
          lte(prRun.month, last),
          inArray(prRun.status, ['approved', 'locked']),
          eq(prRunLine.kind, 'earning'),
          sql`${prRunLine.source} <> 'one_off'`,
        ),
      );
    const people = new Map<
      string,
      { currency: string; months: Map<string, Month> }
    >();
    for (const l of lines) {
      const person = people.get(l.employeeId) ?? {
        currency: l.currency,
        months: new Map<string, Month>(),
      };
      const m = person.months.get(l.month) ?? { wage: 0n, gross: 0n };
      if (l.countsInGross) m.gross += l.amount;
      if (l.tags?.includes(WAGE_TAG)) m.wage += l.amount;
      person.months.set(l.month, m);
      people.set(l.employeeId, person);
    }
    const already = await db
      .select()
      .from(prAdjustment)
      .where(this.ofYear(year, first));
    const rules = new Map<string, BonusRule | undefined>();
    const out: Array<{
      employeeId: string;
      currency: string;
      months: number;
      earned: bigint;
      paid: bigint;
      payable: bigint;
    }> = [];
    for (const [employeeId, person] of people) {
      let earned = 0n;
      for (const [month, m] of person.months) {
        if (!rules.has(month)) {
          const [y, n] = month.split('-').map(Number);
          const end = new Date(Date.UTC(y, n, 0)).toISOString().slice(0, 10);
          const found = await this.rules.inForce(
            db,
            s.rulePack,
            end,
            s.ptState,
          );
          rules.set(month, found.rules.bonus);
        }
        const rule = rules.get(month);
        if (!rule)
          throw new ConflictException(`There is no bonus rule for ${month}`);
        earned += bonusAccrual(
          m.wage,
          m.gross,
          rule,
          currency(person.currency),
          s.roundingMode,
        ).amountMinor;
      }
      const paid = already
        .filter((a) => a.employeeId === employeeId)
        .reduce((t, a) => t + a.amountMinor, 0n);
      out.push({
        employeeId,
        currency: person.currency,
        months: person.months.size,
        earned,
        paid,
        payable: earned > paid ? earned - paid : 0n,
      });
    }
    return out;
  }
}
