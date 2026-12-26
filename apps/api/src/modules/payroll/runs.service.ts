import { LegalEntitiesService } from '../../core/org';
import type { SettlementDeadlineRule } from './rules/presets';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LOANS_FEATURE_KEY,
  PAYROLL_EVENTS,
  type PayrollExitReason,
  PAYROLL_EXIT_REASONS,
} from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  sql,
  gt,
  desc,
  lte,
} from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { boundedKey } from '../../core/common/idempotency-key';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { EmployeesService } from '../employees';
import { AccountsService, LifecycleService } from '../loans';
import { RosterService, ExitsService } from '../people';
import { AdjustmentsService } from './adjustments.service';
import { breakdown } from './domain/breakdown';
import { type ComponentKind } from './domain/engine';
import { WEEKLY_PAY_LOCK } from './weekly-pay.service';
import { WAGE_TAG, type EngineInput } from './domain/engine';
import { journalLines } from './domain/journal';
import type { PrepareRunDto, RunActionDto } from './dto/payroll.dto';
import {
  prAdjustment,
  prEncashmentPayment,
  prLoanRecovery,
  prComponent,
  prPayslip,
  prRun,
  prRunLine,
  prStructureLine,
} from './entities/payroll';
import {
  LOAN_RECOVERY_CODE,
  SlipService,
  asRule,
  type Baseline,
  type BaselineLine,
  type SlipContext,
} from './slip.service';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';
import { StructuresService } from './structures.service';

const MONTHS_PER_YEAR = 12;
const BONUS_LINE = 'BONUS_PAYOUT';
const listConfig: ListQueryConfig = {
  fields: {
    month: prRun.month,
    status: prRun.status,
    createdAt: prRun.createdAt,
  },
  searchFields: ['month'],
  defaultSort: { field: 'month', direction: 'desc' },
};
type Wire<T> = { [K in keyof T]: T[K] extends bigint ? string : T[K] };

/** Money crosses the wire as a string of minor units. */
const out = <T extends Record<string, unknown>>(row: T): Wire<T> =>
  Object.fromEntries(
    Object.entries(row).map(([k, v]) => [
      k,
      typeof v === 'bigint' ? v.toString() : v,
    ]),
  ) as Wire<T>;
const lastDayOf = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
};

/** A month's payroll: prepared as a draft, approved by someone else (which posts one journal), then locked. */
import { LeaveAccrualService, UnpaidLeaveService } from '../leave';
import { AttendancePeriodsService } from '../attendance';
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';

/** A correction that found no difference; nothing is written. */
export class NothingToCorrect extends ConflictException {
  constructor() {
    super('Nothing to correct: the run already matches');
  }
}

@Injectable()
export class RunsService {
  constructor(
    private readonly leave: UnpaidLeaveService,
    private readonly accrual: LeaveAccrualService,
    private readonly attendance: AttendancePeriodsService,
    private readonly tenantDb: TenantDbService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly structures: StructuresService,
    private readonly adjustments: AdjustmentsService,
    private readonly roster: RosterService,
    private readonly exits: ExitsService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly events: EventsService,
    private readonly employees: EmployeesService,
    private readonly loans: AccountsService,
    private readonly lifecycle: LifecycleService,
    private readonly flags: FeatureFlagsService,
    private readonly slips: SlipService,
    private readonly entities: LegalEntitiesService,
  ) {}

  /**
   * Unpaid days and overtime from one source, never two: the locked attendance month when Attendance is on (it
   * already includes leave), otherwise Leave. Days entered on the run replace either for that person.
   */
  private async monthInputs(
    tenant: TenantContext,
    dto: PrepareRunDto,
    exit?: { employeeId: string; leftOn: string },
  ) {
    const unpaid = new Map<string, number>();
    const overtime = new Map<string, NonNullable<EngineInput['overtime']>>();
    const shiftDays = new Map<string, Record<string, number>>();
    const quantity = new Map<string, NonNullable<EngineInput['quantity']>>();
    if (tenant.enabledFeatures.has('attendance')) {
      const month = exit
        ? await this.leaverMonth(tenant, dto.month, exit)
        : await this.attendance.summaries(tenant, dto.month);
      if (!month)
        throw new ConflictException(
          `Lock attendance for ${dto.month} before preparing its payroll`,
        );
      for (const [id, row] of month) {
        unpaid.set(id, row.unpaidUnits / LEAVE_UNITS_PER_DAY);
        shiftDays.set(id, row.shiftDays);
        quantity.set(id, {
          paidDayUnits: row.paidDayUnits,
          regularMinutes: row.regularMinutes,
          untrackedDays: row.untrackedDays,
        });
        overtime.set(id, {
          workingMinutes: row.otWorkingMinutes,
          weeklyOffMinutes: row.otWeeklyOffMinutes,
          holidayMinutes: row.otHolidayMinutes,
        });
      }
    } else if (tenant.enabledFeatures.has('leave'))
      for (const [id, units] of await this.leave.forMonth(tenant, dto.month))
        unpaid.set(id, units / LEAVE_UNITS_PER_DAY);
    for (const u of dto.unpaid ?? []) unpaid.set(u.employeeId, u.days);
    return { unpaid, overtime, shiftDays, quantity };
  }

  /** A leaver's own frozen days: locked for them up to their last day, or with the whole month. */
  private async leaverMonth(
    tenant: TenantContext,
    month: string,
    exit: { employeeId: string; leftOn: string },
  ) {
    const own = await this.attendance.summaryOf(tenant, month, exit.employeeId);
    if (!own || (own.upTo && own.upTo !== exit.leftOn))
      throw new ConflictException({
        statusCode: 409,
        code: 'ATTENDANCE_NOT_LOCKED',
        message: `Lock their attendance up to ${exit.leftOn} before settling them`,
      });
    return new Map(own.row ? [[exit.employeeId, own.row]] : []);
  }

  /**
   * A bonus is expensed month by month as it accrues. Paying it debits what is still owed on that ledger, and only
   * a payout beyond it is charged as cost again.
   */
  private async clearAccruedBonus<
    L extends {
      code: string;
      amountMinor: bigint;
      expenseLedgerId?: string | null;
      payableLedgerId?: string | null;
    },
  >(
    db: NodePgDatabase,
    employeeId: string,
    comps: (typeof prComponent.$inferSelect)[],
    lines: L[],
    ledgerOf: (l: L) => { expense: string | null },
  ): Promise<L[]> {
    const accrual = comps.find((c) => c.statutory === 'bonus');
    const owedOn = accrual?.payableLedgerId;
    if (!owedOn || !lines.some((l) => l.code === BONUS_LINE)) return lines;
    const paid = await db
      .select({ line: prRunLine })
      .from(prRunLine)
      .innerJoin(prPayslip, eq(prPayslip.id, prRunLine.payslipId))
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .where(
        and(
          eq(prPayslip.employeeId, employeeId),
          inArray(prRun.status, ['approved', 'locked']),
        ),
      );
    let owed = paid.reduce((t, { line }) => {
      if (line.componentCode === accrual.code) return t + line.amountMinor;
      return line.componentCode === BONUS_LINE &&
        line.expenseLedgerId === owedOn
        ? t - line.amountMinor
        : t;
    }, 0n);
    return lines.flatMap((l) => {
      if (l.code !== BONUS_LINE || owed <= 0n) return [l];
      const cleared = owed < l.amountMinor ? owed : l.amountMinor;
      owed -= cleared;
      const rest = l.amountMinor - cleared;
      const fromAccrual = {
        ...l,
        amountMinor: cleared,
        expenseLedgerId: owedOn,
        payableLedgerId: l.payableLedgerId ?? owedOn,
      };
      return rest
        ? [
            fromAccrual,
            { ...l, amountMinor: rest, expenseLedgerId: ledgerOf(l).expense },
          ]
        : [fromAccrual];
    });
  }

  async list(tenant: TenantContext, query: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, prRun, query, listConfig),
    );
    const ids = page.rows.filter((r) => r.employeeId).map((r) => r.employeeId!);
    const names = await this.employees.namesOf(tenant, ids);
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...out(r),
        employeeName: r.employeeId ? (names.get(r.employeeId) ?? '') : null,
      })),
    };
  }

  /**
   * Totals of a run by component (the statutory summary: PF, ESI, PT, TDS and the rest) and a tie-out: gross less
   * deductions must equal net, and the component totals must equal the payslip totals, or the run is inconsistent.
   */
  async summary(tenant: TenantContext, id: string) {
    const run = await this.get(tenant, id);
    const byCode = new Map<
      string,
      {
        code: string;
        name: string;
        kind: string;
        amount: bigint;
        people: number;
      }
    >();
    for (const slip of run.payslips)
      for (const l of slip.lines) {
        const row = byCode.get(l.componentCode) ?? {
          code: l.componentCode,
          name: l.componentName,
          kind: l.kind,
          amount: 0n,
          people: 0,
        };
        row.amount += BigInt(l.amountMinor);
        row.people += 1;
        byCode.set(l.componentCode, row);
      }
    const rows = [...byCode.values()];
    const sum = (kind: string) =>
      rows.filter((r) => r.kind === kind).reduce((t, r) => t + r.amount, 0n);
    const slipNet = run.payslips.reduce((t, p) => t + BigInt(p.netMinor), 0n);
    const earnings = sum('earning');
    const deductions = sum('deduction');
    return {
      runId: id,
      month: run.month,
      currency: run.currency,
      employees: run.payslips.length,
      components: rows.map((r) => ({ ...r, amount: r.amount.toString() })),
      byDepartment: breakdown(run.payslips, 'departmentId'),
      byBranch: breakdown(run.payslips, 'branchId'),
      tieOut: {
        earningsMinor: earnings.toString(),
        deductionsMinor: deductions.toString(),
        netFromComponentsMinor: (earnings - deductions).toString(),
        netFromPayslipsMinor: slipNet.toString(),
        runNetMinor: run.totalNetMinor,
        balanced:
          earnings - deductions === slipNet &&
          slipNet.toString() === run.totalNetMinor,
      },
    };
  }

  /** A person's own payslips, from approved runs only. A hold delays payment, not the payslip. */
  async payslipsOf(tenant: TenantContext, employeeId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          runId: prRun.id,
          month: prRun.month,
          kind: prRun.kind,
          currency: prRun.currency,
          netMinor: prPayslip.netMinor,
        })
        .from(prPayslip)
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .where(
          and(
            eq(prPayslip.employeeId, employeeId),
            inArray(prRun.status, ['approved', 'locked']),
          ),
        )
        .orderBy(desc(prRun.month), desc(prRun.approvedAt)),
    );
    return rows.map((r) => ({ ...r, netMinor: String(r.netMinor) }));
  }

  async issuedPayslip(
    tenant: TenantContext,
    runId: string,
    employeeId: string,
  ) {
    const found = await this.payslip(tenant, runId, employeeId);
    if (!['approved', 'locked'].includes(found.run.status))
      throw new NotFoundException('Payslip not found');
    return found;
  }

  async get(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [run] = await db.select().from(prRun).where(eq(prRun.id, id));
      assertFound(run, 'Run');
      const slips = await db
        .select()
        .from(prPayslip)
        .where(eq(prPayslip.runId, id))
        .orderBy(asc(prPayslip.employeeId));
      const lines = slips.length
        ? await db
            .select()
            .from(prRunLine)
            .where(
              inArray(
                prRunLine.payslipId,
                slips.map((s) => s.id),
              ),
            )
        : [];
      const recoveries = await db
        .select()
        .from(prLoanRecovery)
        .where(eq(prLoanRecovery.runId, id));
      const deadline = (
        run.ruleSnapshot as { rules?: { key: string; value: unknown }[] }
      ).rules?.find((r) => r.key === 'settlement_deadline')?.value as
        SettlementDeadlineRule | undefined;
      return {
        ...out(run),
        // The date the law wants a leaver paid by; absent when no rule sets one.
        payBy:
          run.leavingDate && deadline
            ? new Date(Date.parse(run.leavingDate) + deadline.days * 86_400_000)
                .toISOString()
                .slice(0, 10)
            : null,
        loanRecoveries: recoveries.map((r) => out(r)),
        payslips: slips.map((s) => ({
          ...out(s),
          lines: lines.filter((l) => l.payslipId === s.id).map((l) => out(l)),
        })),
      };
    });
  }

  /** Calculates every employee on the payroll for the month. Running it again replaces a draft; it never touches an approved run. */
  async prepare(
    tenant: TenantContext,
    dto: PrepareRunDto,
    /** Set to settle one person who is leaving instead. */
    exit?: {
      employeeId: string;
      joinedOn: string;
      leftOn: string;
      reason?: PayrollExitReason;
    },
  ) {
    const kind = exit
      ? 'settlement'
      : dto.supplementary
        ? 'supplementary'
        : 'regular';
    const lastDay = lastDayOf(dto.month);
    const wanted = dto.employeeIds ? new Set(dto.employeeIds) : null;
    const roster = (await this.roster.forMonth(tenant, dto.month)).filter(
      (r) => !wanted || wanted.has(r.employeeId),
    );
    // Loan instalments are read before the transaction: they live in another module's tables. Loans is optional, so
    // a tenant without it never touches those tables.
    const loansOn =
      kind !== 'supplementary' &&
      (await this.flags.isEnabled(tenant.tenantId, LOANS_FEATURE_KEY));
    const dues: SlipContext['dues'] = !loansOn
      ? (new Map() as SlipContext['dues'])
      : exit
        ? new Map([
            [
              exit.employeeId,
              await this.loans.payoffForEmployee(
                tenant,
                exit.employeeId,
                lastDay,
              ),
            ],
          ])
        : await this.loans.dueForEmployees(
            tenant,
            roster.map((r) => r.employeeId),
            lastDay,
          );
    const names = await this.employees.namesOf(
      tenant,
      roster.map((r) => r.employeeId),
    );
    const { unpaid, overtime, shiftDays, quantity } = await this.monthInputs(
      tenant,
      dto,
      exit,
    );
    const recorded = await this.encashable(tenant, lastDay, exit);
    const employment = await this.roster.employment(tenant);
    const departments = new Map(
      [
        ...(await this.employees.placementsOf(
          tenant,
          roster.map((r) => r.employeeId),
        )),
      ].map(([id, p]) => [id, p.departmentId]),
    );
    // As of the month's end, so pay prepared after a transfer still belongs where the person was.
    const branches = await this.roster.branchesOf(
      tenant,
      roster.map((r) => r.employeeId),
      lastDay,
    );
    const entities = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.entities.byBranch(db),
    );
    const earlierMonths = exit
      ? await this.roster.payrollMonthsBefore(
          tenant,
          exit.employeeId,
          dto.month,
        )
      : [];
    const skipped: Array<{ employeeId: string; reason: string }> = [];
    const runId = await this.tenantDb.withTenantDb(tenant, (conn) =>
      conn.transaction(async (db) => {
        await db.execute(WEEKLY_PAY_LOCK);
        const s = await this.settings.read(db);
        const [regular] = await db
          .select()
          .from(prRun)
          .where(and(eq(prRun.month, dto.month), eq(prRun.kind, 'regular')))
          .for('update');
        if (
          kind === 'supplementary' &&
          (!regular || regular.status === 'draft')
        )
          throw new ConflictException(
            `Approve the ${dto.month} run before correcting it`,
          );
        if (exit)
          await this.assertSettleable(db, dto.month, exit, earlierMonths);
        if (kind === 'regular' && regular && regular.status !== 'draft')
          throw new ConflictException(
            `The ${dto.month} run is already ${regular.status}`,
          );
        const [existing] =
          kind === 'regular'
            ? [regular]
            : await db
                .select()
                .from(prRun)
                .where(
                  and(
                    eq(prRun.status, 'draft'),
                    eq(prRun.kind, kind),
                    exit
                      ? eq(prRun.employeeId, exit.employeeId)
                      : eq(prRun.month, dto.month),
                  ),
                )
                .for('update');
        if (existing) {
          const old = await db
            .select({ id: prPayslip.id })
            .from(prPayslip)
            .where(eq(prPayslip.runId, existing.id));
          if (old.length)
            await db.delete(prRunLine).where(
              inArray(
                prRunLine.payslipId,
                old.map((o) => o.id),
              ),
            );
          await db.delete(prPayslip).where(eq(prPayslip.runId, existing.id));
          await db
            .delete(prEncashmentPayment)
            .where(eq(prEncashmentPayment.runId, existing.id));
          await db
            .update(prAdjustment)
            .set({ appliedRunId: null })
            .where(eq(prAdjustment.appliedRunId, existing.id));
        }
        if (exit)
          await this.releaseFromDrafts(db, exit.employeeId, existing?.id);
        const comps = await db
          .select()
          .from(prComponent)
          .where(eq(prComponent.isActive, true))
          .orderBy(asc(prComponent.sortOrder), asc(prComponent.code));
        const structLines = await db.select().from(prStructureLine);
        const [fyMonth, fyYear] = (() => {
          const [y, m] = dto.month.split('-').map(Number);
          return [s.fyStartMonth, m >= s.fyStartMonth ? y : y - 1] as const;
        })();
        const fyStart = `${fyYear}-${String(fyMonth).padStart(2, '0')}`;
        const monthNo = Number(dto.month.slice(5, 7));
        const monthsRemaining =
          MONTHS_PER_YEAR -
          ((monthNo - s.fyStartMonth + MONTHS_PER_YEAR) % MONTHS_PER_YEAR);
        const prior = await db
          .select({ run: prRun, slip: prPayslip })
          .from(prPayslip)
          .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
          .where(
            and(
              gte(prRun.month, fyStart),
              lt(prRun.month, dto.month),
              inArray(prRun.status, ['approved', 'locked']),
            ),
          );
        const pending = exit
          ? await this.adjustments.pendingFor(db, exit.employeeId)
          : await this.adjustments.pending(db, dto.month);
        // Someone settled for this month is paid by their settlement, not again by the month's run. A draft left
        // over from an exit that was cancelled or moved does not count.
        const settled = new Set(
          kind === 'regular'
            ? (
                await db
                  .select()
                  .from(prRun)
                  .where(
                    and(
                      eq(prRun.month, dto.month),
                      eq(prRun.kind, 'settlement'),
                    ),
                  )
              )
                .filter(
                  (x) =>
                    x.status !== 'draft' ||
                    employment.get(x.employeeId!)?.at(-1)?.leftOn ===
                      x.leavingDate,
                )
                .map((x) => x.employeeId)
            : [],
        );
        const baseline = new Map<string, Baseline>();
        // A correction belongs to the company that paid what it corrects, whatever has been edited since.
        const paidAs = new Map<string, string | null>();
        if (kind !== 'regular') {
          const paid = await db
            .select({ slip: prPayslip })
            .from(prPayslip)
            .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
            .where(
              and(
                eq(prRun.month, dto.month),
                inArray(prRun.status, ['approved', 'locked']),
              ),
            );
          const paidLines = paid.length
            ? await db
                .select()
                .from(prRunLine)
                .where(
                  inArray(
                    prRunLine.payslipId,
                    paid.map((p) => p.slip.id),
                  ),
                )
            : [];
          for (const { slip } of paid) {
            paidAs.set(slip.employeeId, slip.entityId);
            branches.set(
              slip.employeeId,
              (slip.inputs.branchId as string | null | undefined) ?? null,
            );
            const b = baseline.get(slip.employeeId) ?? {
              lines: new Map<string, BaselineLine>(),
              gross: 0n,
              deductions: 0n,
              employer: 0n,
              taxable: 0n,
              tds: 0n,
              oneOffTaxable: 0n,
            };
            let arrears = 0n;
            let recoveries = 0n;
            let reversed = 0n;
            for (const l of paidLines.filter((x) => x.payslipId === slip.id)) {
              if (l.source === 'one_off') {
                if (l.kind === 'earning') arrears += l.amountMinor;
                else if (l.kind === 'employer') reversed += l.amountMinor;
                else recoveries += l.amountMinor;
                continue;
              }
              const at = `${l.source}:${l.componentCode}`;
              b.lines.set(at, {
                code: l.componentCode,
                source: l.source,
                amount: (b.lines.get(at)?.amount ?? 0n) + l.amountMinor,
                name: l.componentName,
                kind: l.kind as ComponentKind,
              });
            }
            b.gross += slip.grossMinor - arrears;
            b.deductions += slip.deductionsMinor - recoveries;
            b.employer += slip.employerMinor - reversed;
            b.taxable += slip.taxableMinor - slip.oneOffTaxableMinor;
            b.oneOffTaxable += slip.oneOffTaxableMinor;
            b.tds += slip.tdsMinor;
            baseline.set(slip.employeeId, b);
          }
        }
        if (existing && exit)
          await db
            .update(prRun)
            .set({ month: dto.month, leavingDate: exit.leftOn })
            .where(eq(prRun.id, existing.id));
        const [run] = existing
          ? [existing]
          : await db
              .insert(prRun)
              .values({
                month: dto.month,
                kind,
                supplementsRunId:
                  kind === 'supplementary' ? regular?.id : undefined,
                employeeId: exit?.employeeId,
                leavingDate: exit?.leftOn,
                currency: 'XXX',
                roundingMode: s.roundingMode,
                preparedBy: tenant.userId,
              })
              .returning();
        const snapshotKeys = new Map<string, unknown>();
        let cur: string | undefined;
        let totals = { gross: 0n, net: 0n, employer: 0n };
        let written = 0;
        const held = new Set(
          (await db.select().from(prEncashmentPayment)).map(
            (p) => p.leaveEntryId,
          ),
        );
        const encashments = recorded.filter((e) => !held.has(e.id));
        const ctx: SlipContext = {
          tenant,
          month: dto.month,
          lastDay,
          kind,
          exit,
          settings: s,
          components: comps,
          structureLines: structLines,
          monthsRemaining,
          prior,
          pending,
          baseline,
          dues,
          unpaid,
          overtime,
          shiftDays,
          quantity,
          encashments,
          names,
          departments,
          branches,
          entities,
        };
        for (const r of roster) {
          if (settled.has(r.employeeId)) {
            skipped.push({ employeeId: r.employeeId, reason: 'SETTLED' });
            continue;
          }
          const made = await this.slips.build(db, ctx, r);
          if (made.skip) {
            skipped.push({ employeeId: r.employeeId, reason: made.skip });
            continue;
          }
          const { assignment, slip, lines, sums, recoveries, mine, owed } =
            made;
          if (cur && cur !== assignment.currency)
            throw new BadRequestException('One run pays in one currency');
          cur = assignment.currency;
          for (const sn of made.snapshot) snapshotKeys.set(sn.key, sn);
          const net = sums.gross - sums.deductions;
          const [row] = await db
            .insert(prPayslip)
            .values({
              runId: run.id,
              employeeId: r.employeeId,
              entityId: paidAs.has(r.employeeId)
                ? paidAs.get(r.employeeId)
                : (ctx.entities.get(ctx.branches.get(r.employeeId) ?? '') ??
                  null),
              employeeCode: r.employeeCode,
              employeeName: names.get(r.employeeId) ?? '',
              currency: assignment.currency,
              unpaidDays: unpaid.get(r.employeeId) ?? 0,
              activeDays: r.activeDays,
              payableDays: slip.payableDays,
              grossMinor: sums.gross,
              deductionsMinor: sums.deductions,
              employerMinor: sums.employer,
              netMinor: net,
              taxableMinor: sums.taxable,
              oneOffTaxableMinor: slip.oneOffTaxableMinor,
              inputs: made.inputs,
              tdsMinor: sums.tds,
              warnings: slip.warnings,
            })
            .returning({ id: prPayslip.id });
          // Computed pay and encashment are more of the wage, so they post where this person's wage does.
          const wageComponent = comps.find(
            (x) =>
              x.kind === 'earning' &&
              x.tags.includes(WAGE_TAG) &&
              made.componentIds.has(x.id),
          );
          const ledgerOf = (l: (typeof lines)[number]) => {
            if (l.code === LOAN_RECOVERY_CODE)
              return { expense: null, payable: s.loanRecoveryLedgerId };
            if (l.expenseLedgerId || l.payableLedgerId)
              return {
                expense: l.expenseLedgerId ?? null,
                payable: l.payableLedgerId ?? null,
              };
            const c =
              l.source === 'component'
                ? comps.find((x) => x.code === l.code)
                : wageComponent;
            return {
              expense: c?.expenseLedgerId ?? null,
              payable: c?.payableLedgerId ?? null,
            };
          };
          const nonZero = lines.filter((l) => l.amountMinor !== 0n);
          const shown = await this.clearAccruedBonus(
            db,
            r.employeeId,
            comps,
            nonZero,
            ledgerOf,
          );
          if (shown.length)
            await db.insert(prRunLine).values(
              shown.map((l) => ({
                payslipId: row.id,
                componentCode: l.code,
                componentName: l.name,
                source: l.source,
                kind: l.kind,
                amountMinor: l.amountMinor,
                currency: assignment.currency,
                expenseLedgerId: ledgerOf(l).expense,
                payableLedgerId: ledgerOf(l).payable,
              })),
            );
          if (recoveries.length)
            await db.insert(prLoanRecovery).values(
              recoveries.map((x) => ({
                runId: run.id,
                payslipId: row.id,
                employeeId: r.employeeId,
                loanAccountId: x.accountId,
                loanAccountNo: x.accountNo,
                amountMinor: x.amountMinor,
                prepayMinor: x.prepayMinor,
                currency: assignment.currency,
              })),
            );
          if (owed.length)
            await db.insert(prEncashmentPayment).values(
              owed.map((e) => ({
                leaveEntryId: e.id,
                runId: run.id,
                employeeId: r.employeeId,
                units: e.units,
              })),
            );
          if (mine.length)
            await db
              .update(prAdjustment)
              .set({ appliedRunId: run.id })
              .where(
                inArray(
                  prAdjustment.id,
                  mine.map((a) => a.id),
                ),
              );
          totals = {
            gross: totals.gross + sums.gross,
            net: totals.net + net,
            employer: totals.employer + sums.employer,
          };
          written++;
        }
        if (kind === 'supplementary' && !written) throw new NothingToCorrect();
        if (exit && !written)
          throw new ConflictException(
            `Nothing to settle${skipped[0] ? `: ${skipped[0].reason}` : ''}`,
          );
        await db
          .update(prRun)
          .set({
            currency: cur ?? 'XXX',
            roundingMode: s.roundingMode,
            ruleSnapshot: {
              rules: [...snapshotKeys.values()],
              skipped,
              exitReason: exit?.reason,
            },
            totalGrossMinor: totals.gross,
            totalNetMinor: totals.net,
            totalEmployerMinor: totals.employer,
            preparedBy: tenant.userId,
            preparedAt: sql`now()`,
          })
          .where(eq(prRun.id, run.id));
        return run.id;
      }),
    );
    return { ...(await this.get(tenant, runId)), skipped };
  }

  /**
   * The settlement of someone who has left: their last month, less anything already paid for it, with everything
   * still owed to or by them.
   */
  async settle(
    tenant: TenantContext,
    employeeId: string,
    reason?: PayrollExitReason,
  ) {
    const stint = await this.roster.lastStint(tenant, employeeId);
    if (!stint?.leftOn)
      throw new BadRequestException('Record their leaving date first');
    return this.prepare(
      tenant,
      { month: stint.leftOn.slice(0, 7), employeeIds: [employeeId] },
      {
        employeeId,
        joinedOn: stint.joinedOn,
        leftOn: stint.leftOn,
        reason:
          reason ?? (await this.exitReason(tenant, employeeId, stint.leftOn)),
      },
    );
  }

  /** Death or disablement recorded on the person's exit, when nothing was chosen. */
  private async exitReason(
    tenant: TenantContext,
    employeeId: string,
    leftOn: string,
  ) {
    const kind = await this.exits.kindOf(tenant, employeeId, leftOn);
    return PAYROLL_EXIT_REASONS.find((r) => r === kind);
  }

  /**
   * Encashed leave this run may pay. Days encashed because someone is leaving are paid only by their settlement,
   * and are given back if the leaving date they were worked out for no longer stands.
   */
  private async encashable(
    tenant: TenantContext,
    lastDay: string,
    exit?: { employeeId: string; leftOn: string },
  ) {
    if (!tenant.enabledFeatures.has('leave')) return [];
    if (exit) {
      const own = async () =>
        (await this.accrual.encashments(tenant, '9999-01-01')).filter(
          (e) => e.employeeId === exit.employeeId,
        );
      // Anything unpaid from an earlier attempt goes back first, so the balance is counted afresh.
      await this.undoUnpaid(
        tenant,
        (await own()).filter((e) => e.exitDate),
      );
      await this.accrual.encashOnExit(tenant, exit.employeeId, exit.leftOn);
      return own();
    }
    const all = await this.accrual.encashments(tenant, lastDay);
    const exits = all.filter((e) => e.exitDate);
    if (exits.length) {
      const employment = await this.roster.employment(tenant);
      await this.undoUnpaid(
        tenant,
        exits.filter(
          (e) => employment.get(e.employeeId)?.at(-1)?.leftOn !== e.exitDate,
        ),
      );
    }
    return all.filter((e) => !e.exitDate);
  }

  private async undoUnpaid(tenant: TenantContext, entries: { id: string }[]) {
    if (!entries.length) return;
    const paid = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: prEncashmentPayment.leaveEntryId })
        .from(prEncashmentPayment)
        .leftJoin(prRun, eq(prRun.id, prEncashmentPayment.runId))
        .where(
          and(
            inArray(
              prEncashmentPayment.leaveEntryId,
              entries.map((e) => e.id),
            ),
            // A draft has paid nothing yet; an entry without a run was settled outside payroll.
            sql`${prRun.status} is distinct from 'draft'`,
          ),
        ),
    );
    const done = new Set(paid.map((p) => p.id));
    await this.accrual.undoExitEncashments(
      tenant,
      entries.filter((e) => !done.has(e.id)).map((e) => e.id),
    );
  }

  /** Takes one person out of other draft runs, giving up what those drafts had claimed for them. */
  private async releaseFromDrafts(
    db: NodePgDatabase,
    employeeId: string,
    keep?: string,
  ) {
    const rows = await db
      .select({ run: prRun, slip: prPayslip })
      .from(prPayslip)
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .where(
        and(eq(prPayslip.employeeId, employeeId), eq(prRun.status, 'draft')),
      )
      .for('update');
    for (const { run, slip } of rows) {
      if (run.id === keep) continue;
      await db.delete(prRunLine).where(eq(prRunLine.payslipId, slip.id));
      await db
        .delete(prLoanRecovery)
        .where(eq(prLoanRecovery.payslipId, slip.id));
      await db.delete(prPayslip).where(eq(prPayslip.id, slip.id));
      await db
        .delete(prEncashmentPayment)
        .where(
          and(
            eq(prEncashmentPayment.runId, run.id),
            eq(prEncashmentPayment.employeeId, employeeId),
          ),
        );
      await db
        .update(prAdjustment)
        .set({ appliedRunId: null })
        .where(
          and(
            eq(prAdjustment.appliedRunId, run.id),
            eq(prAdjustment.employeeId, employeeId),
          ),
        );
      // Recorded on the draft, so it cannot be approved without them if the settlement is dropped.
      const snapshot = run.ruleSnapshot as {
        skipped?: { employeeId: string; reason: string }[];
      };
      await db
        .update(prRun)
        .set({
          ruleSnapshot: {
            ...snapshot,
            skipped: [
              ...(snapshot.skipped ?? []),
              { employeeId, reason: 'SETTLED' },
            ],
          },
          totalGrossMinor: run.totalGrossMinor - slip.grossMinor,
          totalNetMinor: run.totalNetMinor - slip.netMinor,
          totalEmployerMinor: run.totalEmployerMinor - slip.employerMinor,
        })
        .where(eq(prRun.id, run.id));
    }
  }

  /** A draft that left someone to their settlement cannot be approved once that settlement is gone. */
  private async assertSettlementsStand(
    tx: NodePgDatabase,
    run: typeof prRun.$inferSelect,
  ) {
    const left = (
      (
        run.ruleSnapshot as {
          skipped?: { employeeId: string; reason: string }[];
        }
      ).skipped ?? []
    ).filter((x) => x.reason === 'SETTLED');
    if (!left.length) return;
    const settlements = await tx
      .select({ employeeId: prRun.employeeId })
      .from(prRun)
      .where(and(eq(prRun.month, run.month), eq(prRun.kind, 'settlement')));
    const have = new Set(settlements.map((x) => x.employeeId));
    if (left.some((x) => !have.has(x.employeeId)))
      throw new ConflictException(
        'A settlement this run left someone to was dropped: prepare it again',
      );
  }

  /** Drops a draft settlement, for an exit that was cancelled or prepared by mistake. */
  async discard(tenant: TenantContext, id: string) {
    const run = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [found] = await tx
          .select()
          .from(prRun)
          .where(eq(prRun.id, id))
          .for('update');
        assertFound(found, 'Run');
        if (found.kind !== 'settlement' || found.status !== 'draft')
          throw new ConflictException('Only a draft settlement can be dropped');
        await this.releaseFromDrafts(tx, found.employeeId!);
        await tx.delete(prRun).where(eq(prRun.id, id));
        return found;
      }),
    );
    if (tenant.enabledFeatures.has('leave')) {
      const all = await this.accrual.encashments(tenant, '9999-01-01');
      await this.undoUnpaid(
        tenant,
        all.filter((e) => e.employeeId === run.employeeId && e.exitDate),
      );
    }
    return { discarded: true };
  }

  private async assertSettleable(
    db: NodePgDatabase,
    month: string,
    exit: { employeeId: string; leftOn: string },
    unpaidMonths: string[],
  ) {
    const [done] = await db
      .select({ id: prRun.id })
      .from(prRun)
      .where(
        and(
          eq(prRun.kind, 'settlement'),
          eq(prRun.employeeId, exit.employeeId),
          eq(prRun.leavingDate, exit.leftOn),
          inArray(prRun.status, ['approved', 'locked']),
        ),
      );
    if (done) throw new ConflictException('This exit is already settled');
    const [waiting] = await db
      .select({ month: prRun.month })
      .from(prPayslip)
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .where(
        and(
          eq(prPayslip.employeeId, exit.employeeId),
          eq(prRun.status, 'draft'),
          lt(prRun.month, month),
        ),
      );
    if (waiting)
      throw new ConflictException(`Approve the ${waiting.month} run first`);
    if (!unpaidMonths.length) return;
    const paid = await db
      .select({ month: prRun.month })
      .from(prPayslip)
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .where(
        and(
          eq(prPayslip.employeeId, exit.employeeId),
          inArray(prRun.status, ['approved', 'locked']),
          inArray(prRun.month, unpaidMonths),
        ),
      );
    const have = new Set(paid.map((x) => x.month));
    const missed = unpaidMonths.find((m) => !have.has(m));
    if (missed)
      throw new ConflictException(`They have not been paid for ${missed} yet`);
  }

  /** Two runs of one month must not both pay someone: the second to be approved is worked out again. */
  private async assertNotPaidSince(
    tx: NodePgDatabase,
    run: typeof prRun.$inferSelect,
    employeeIds: string[],
  ) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(current_schema() || ${`payroll:${run.month}`}))`,
    );
    const [other] = await tx
      .select({ id: prRun.id })
      .from(prPayslip)
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .where(
        and(
          eq(prRun.month, run.month),
          inArray(prRun.status, ['approved', 'locked']),
          gt(prRun.approvedAt, run.preparedAt),
          inArray(prPayslip.employeeId, employeeIds),
        ),
      )
      .limit(1);
    if (other)
      throw new ConflictException(
        `Someone in this run was paid for ${run.month} after it was prepared: prepare it again`,
      );
  }

  /** A settlement is for one leaving date; if that moved, the figures are wrong. */
  private async assertStillLeaving(tenant: TenantContext, id: string) {
    const [run] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prRun).where(eq(prRun.id, id)),
    );
    if (run?.kind !== 'settlement' || run.status !== 'draft') return;
    const stint = await this.roster.lastStint(tenant, run.employeeId!);
    if (tenant.enabledFeatures.has('leave')) {
      const live = new Set(
        (await this.accrual.encashments(tenant, '9999-01-01')).map((e) => e.id),
      );
      const claimed = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select()
          .from(prEncashmentPayment)
          .where(eq(prEncashmentPayment.runId, id)),
      );
      if (claimed.some((c) => !live.has(c.leaveEntryId)))
        throw new ConflictException(
          'The leave in this settlement changed: prepare it again',
        );
    }
    if (stint?.leftOn !== run.leavingDate)
      throw new ConflictException(
        'The leaving date changed: prepare the settlement again',
      );
  }

  /** Posts one journal for the whole run and freezes it. The preparer cannot approve while that rule is on. */
  /** With Attendance on, the draft must have been worked out from the month as it is locked now. */
  private async assertFresh(tenant: TenantContext, id: string) {
    if (!tenant.enabledFeatures.has('attendance')) return;
    const [run] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prRun).where(eq(prRun.id, id)),
    );
    if (run?.status !== 'draft') return;
    const lockedAt = run.employeeId
      ? (await this.attendance.summaryOf(tenant, run.month, run.employeeId))
          ?.lockedAt
      : await this.attendance.lockedAt(tenant, run.month);
    if (!lockedAt || lockedAt > run.preparedAt)
      throw new ConflictException(
        `Attendance for ${run.month} changed: lock it and prepare the run again`,
      );
  }

  async approve(tenant: TenantContext, id: string, dto: RunActionDto) {
    await this.assertFresh(tenant, id);
    await this.assertStillLeaving(tenant, id);
    const posted = await this.postRun(tenant, id, dto);
    // Loan instalments withheld from pay are repaid after the payroll journal is safely committed. A failure here
    // does not undo the approval; the rows stay unapplied and `applyRecoveries` retries them.
    const recoveries = await this.applyRecoveries(tenant, id);
    return { ...posted, recoveries };
  }

  /** Wages paid by the week after this draft was worked out are not in it, and would be paid again. */
  private async assertNoLaterWeeklyPay(
    tx: NodePgDatabase,
    run: typeof prRun.$inferSelect,
    employeeIds: string[],
  ) {
    if (run.kind === 'supplementary') return;
    const [later] = await tx
      .select({ id: prAdjustment.id })
      .from(prAdjustment)
      .where(
        and(
          eq(prAdjustment.source, 'weekly'),
          isNull(prAdjustment.appliedRunId),
          lte(prAdjustment.month, run.month),
          gt(prAdjustment.createdAt, run.preparedAt),
          inArray(prAdjustment.employeeId, employeeIds),
        ),
      )
      .limit(1);
    if (later)
      throw new ConflictException(
        'Weekly wages were paid after this run was prepared: prepare it again',
      );
    const [reversed] = await tx
      .select({ id: prAdjustment.id })
      .from(prAdjustment)
      .where(
        and(
          eq(prAdjustment.source, 'weekly'),
          lte(prAdjustment.month, run.month),
          gt(prAdjustment.cancelledAt, run.preparedAt),
          inArray(prAdjustment.employeeId, employeeIds),
        ),
      )
      .limit(1);
    if (reversed)
      throw new ConflictException(
        'A weekly payment was reversed after this run was prepared: prepare it again',
      );
  }

  private async postRun(tenant: TenantContext, id: string, dto: RunActionDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Lock the run: a second approval, or a re-preparation that replaces the payslips, waits here and then
        // sees the new status instead of posting a journal for a different payslip set.
        const [run] = await tx
          .select()
          .from(prRun)
          .where(eq(prRun.id, id))
          .for('update');
        assertFound(run, 'Run');
        if (run.status !== 'draft')
          throw new ConflictException(`The run is already ${run.status}`);
        const s = await this.settings.read(tx);
        if (s.separateApprover && run.preparedBy === tenant.userId)
          throw new ForbiddenException(
            'The person who prepared a run cannot approve it',
          );
        if (!s.netPayableLedgerId)
          throw new ConflictException(
            'Set the net salary payable ledger in payroll settings first',
          );
        const slips = await tx
          .select()
          .from(prPayslip)
          .where(eq(prPayslip.runId, id));
        if (!slips.length)
          throw new ConflictException('The run has no payslips');
        await this.assertSettlementsStand(tx, run);
        await this.assertNoLaterWeeklyPay(
          tx,
          run,
          slips.map((x) => x.employeeId),
        );
        await this.assertNotPaidSince(
          tx,
          run,
          slips.map((x) => x.employeeId),
        );
        const lines = await tx
          .select()
          .from(prRunLine)
          .where(
            inArray(
              prRunLine.payslipId,
              slips.map((x) => x.id),
            ),
          );
        const net = slips.reduce((t, x) => t + x.netMinor, 0n);
        const posted = asRule(() =>
          journalLines(
            lines.map((l) => ({
              code: l.componentCode,
              kind: l.kind as ComponentKind,
              amountMinor: l.amountMinor,
              expenseLedgerId: l.expenseLedgerId,
              payableLedgerId: l.payableLedgerId,
            })),
            net,
            s.netPayableLedgerId!,
          ),
        );
        const result = await this.posting.postWithin(tx, {
          voucherTypeId: await this.accounting.journalVoucherTypeId(tx),
          voucherDate: dto.voucherDate ?? lastDayOf(run.month),
          currency: run.currency,
          narration: `Payroll ${run.month}${
            run.kind === 'supplementary'
              ? ' (correction)'
              : run.kind === 'settlement'
                ? ' (final settlement)'
                : ''
          }`,
          source: { type: 'payroll.run', id },
          idempotencyKey: boundedKey(`payroll:run:${id}:approve`),
          actorId: tenant.userId,
          lines: posted,
        });
        await tx
          .update(prRun)
          .set({
            status: 'approved',
            approvedBy: tenant.userId,
            // Compared with prepared_at, so both come from the database clock.
            approvedAt: sql`clock_timestamp()`,
            voucherId: result.voucher.id,
          })
          .where(eq(prRun.id, id));
        await this.events.publish(tx, {
          type: PAYROLL_EVENTS.approved,
          payload: {
            runId: id,
            month: run.month,
            voucherId: result.voucher.id,
          },
          actorId: tenant.userId,
        });
        return { voucherId: result.voucher.id };
      }),
    );
  }

  /** Repays, through the loans module, every instalment this run withheld. Safe to run again: each repayment has its own key. */
  async applyRecoveries(tenant: TenantContext, runId: string) {
    const run = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db.select().from(prRun).where(eq(prRun.id, runId));
      return assertFound(r, 'Run');
    });
    if (run.status === 'draft')
      throw new ConflictException('Approve the run before recovering loans');
    const open = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prLoanRecovery)
        .where(
          and(
            eq(prLoanRecovery.runId, runId),
            isNull(prLoanRecovery.appliedAt),
          ),
        ),
    );
    const failed: Array<{ loanAccountNo: string; message: string }> = [];
    let applied = 0;
    for (const r of open) {
      try {
        const key = `payroll:${runId}:${r.loanAccountId}`;
        for (const [action, amount] of [
          ['repay', r.amountMinor - r.prepayMinor],
          ['prepay', r.prepayMinor],
        ] as const) {
          // Each may have committed on an earlier attempt whose "applied" mark then failed.
          if (
            amount === 0n ||
            (await this.lifecycle.repaymentRecorded(
              tenant,
              r.loanAccountId,
              key,
              action,
            ))
          )
            continue;
          await this.lifecycle[action](tenant, r.loanAccountId, {
            date: lastDayOf(run.month),
            amountMinor: amount.toString(),
            idempotencyKey: key,
          });
        }
        await this.tenantDb.withTenantDb(tenant, (db) =>
          db
            .update(prLoanRecovery)
            .set({ appliedAt: new Date() })
            .where(eq(prLoanRecovery.id, r.id)),
        );
        applied++;
      } catch (e) {
        failed.push({
          loanAccountNo: r.loanAccountNo,
          message: e instanceof Error ? e.message : 'Could not repay',
        });
      }
    }
    return { applied, failed };
  }

  /** One payslip with its lines, for printing. */
  async payslip(tenant: TenantContext, runId: string, employeeId: string) {
    const run = await this.get(tenant, runId);
    const slip = run.payslips.find((p) => p.employeeId === employeeId);
    return { run, slip: assertFound(slip, 'Payslip') };
  }

  /**
   * Net pay per employee with bank details, for the payment file. Only an approved or locked run pays out, and
   * nobody is left out silently: a missing bank account stops the file and names the people.
   */
  async lock(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [run] = await tx.select().from(prRun).where(eq(prRun.id, id));
        assertFound(run, 'Run');
        if (run.status !== 'approved')
          throw new ConflictException('Only an approved run can be locked');
        const [open] = await tx
          .select({ id: prLoanRecovery.id })
          .from(prLoanRecovery)
          .where(
            and(eq(prLoanRecovery.runId, id), isNull(prLoanRecovery.appliedAt)),
          )
          .limit(1);
        if (open)
          throw new ConflictException(
            'Some loan instalments withheld in this run are not repaid yet; apply them first',
          );
        await tx
          .update(prRun)
          .set({ status: 'locked', lockedAt: sql`clock_timestamp()` })
          .where(eq(prRun.id, id));
        await this.events.publish(tx, {
          type: PAYROLL_EVENTS.locked,
          payload: { runId: id, month: run.month },
          actorId: tenant.userId,
        });
        return { status: 'locked' };
      }),
    );
  }
}
