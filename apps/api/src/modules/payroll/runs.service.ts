import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { LOANS_FEATURE_KEY, PAYROLL_EVENTS } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { and, asc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { boundedKey } from '../../core/common/idempotency-key';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import { currency } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PostingService } from '../accounting';
import { EmployeesService } from '../employees';
import { AccountsService, LifecycleService } from '../loans';
import { RosterService } from '../people';
import { AdjustmentsService } from './adjustments.service';
import {
  calculatePayslip,
  type Adjustment,
  type ComponentDef,
  type ComponentKind,
} from './domain/engine';
import { PayrollRuleError } from './domain/formula';
import { journalLines } from './domain/journal';
import type { PrepareRunDto, RunActionDto } from './dto/payroll.dto';
import {
  prAdjustment,
  prLoanRecovery,
  prComponent,
  prPayslip,
  prRun,
  prRunLine,
  prStructureLine,
} from './entities/payroll';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';
import { StructuresService } from './structures.service';

const MONTHS_PER_YEAR = 12;
/** Lines that come from adjustments, not components: a correction never nets them against the first run. */
const EARNING_ADJUSTMENTS = new Set(['ARREAR', 'REIMBURSEMENT']);
/** How each adjustment kind shows on a payslip. */
const ADJUSTMENT_LINE: Record<
  string,
  { code: string; kind: 'earning' | 'deduction' }
> = {
  arrear: { code: 'ARREAR', kind: 'earning' },
  reimbursement: { code: 'REIMBURSEMENT', kind: 'earning' },
  recovery: { code: 'RECOVERY', kind: 'deduction' },
};
const DEDUCTION_ADJUSTMENTS = new Set(['RECOVERY', 'LOAN_RECOVERY']);
const LOAN_RECOVERY_CODE = 'LOAN_RECOVERY';

/** What the month's approved runs have already paid one employee, component by component. */
interface BaselineLine {
  amount: bigint;
  name: string;
  kind: ComponentKind;
}
interface Baseline {
  lines: Map<string, BaselineLine>;
  gross: bigint;
  deductions: bigint;
  employer: bigint;
  taxable: bigint;
  tds: bigint;
}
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
const asRule = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PayrollRuleError) throw new BadRequestException(e.message);
    throw e;
  }
};

/** A month's payroll: prepared as a draft, approved by someone else (which posts one journal), then locked. */
import { UnpaidLeaveService } from '../leave';
import { AttendancePeriodsService } from '../attendance';
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';

@Injectable()
export class RunsService {
  constructor(
    private readonly leave: UnpaidLeaveService,
    private readonly attendance: AttendancePeriodsService,
    private readonly tenantDb: TenantDbService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly structures: StructuresService,
    private readonly adjustments: AdjustmentsService,
    private readonly roster: RosterService,
    private readonly posting: PostingService,
    private readonly accounting: AccountingSettingsService,
    private readonly events: EventsService,
    private readonly employees: EmployeesService,
    private readonly loans: AccountsService,
    private readonly lifecycle: LifecycleService,
    private readonly flags: FeatureFlagsService,
  ) {}

  /**
   * Unpaid days from one source, never two: the locked attendance month when Attendance is on (it already includes
   * leave), otherwise Leave. Days entered on the run replace either for that person.
   */
  private async unpaidDays(tenant: TenantContext, dto: PrepareRunDto) {
    const days = new Map<string, number>();
    if (tenant.enabledFeatures.has('attendance')) {
      const month = await this.attendance.summaries(tenant, dto.month);
      if (!month)
        throw new ConflictException(
          `Lock attendance for ${dto.month} before preparing its payroll`,
        );
      for (const [id, row] of month)
        days.set(id, row.unpaidUnits / LEAVE_UNITS_PER_DAY);
    } else if (tenant.enabledFeatures.has('leave'))
      for (const [id, units] of await this.leave.forMonth(tenant, dto.month))
        days.set(id, units / LEAVE_UNITS_PER_DAY);
    for (const u of dto.unpaid ?? []) days.set(u.employeeId, u.days);
    return days;
  }

  async list(tenant: TenantContext, query: ListQueryDto) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, prRun, query, listConfig),
    );
    return { ...page, rows: page.rows.map((r) => out(r)) };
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
      return {
        ...out(run),
        loanRecoveries: recoveries.map((r) => out(r)),
        payslips: slips.map((s) => ({
          ...out(s),
          lines: lines.filter((l) => l.payslipId === s.id).map((l) => out(l)),
        })),
      };
    });
  }

  /** Calculates every employee on the payroll for the month. Running it again replaces a draft; it never touches an approved run. */
  async prepare(tenant: TenantContext, dto: PrepareRunDto) {
    const kind = dto.supplementary ? 'supplementary' : 'regular';
    const lastDay = lastDayOf(dto.month);
    const wanted = dto.employeeIds ? new Set(dto.employeeIds) : null;
    const roster = (await this.roster.forMonth(tenant, dto.month)).filter(
      (r) => !wanted || wanted.has(r.employeeId),
    );
    // Loan instalments are read before the transaction: they live in another module's tables. Loans is optional, so
    // a tenant without it never touches those tables.
    const loansOn =
      kind === 'regular' &&
      (await this.flags.isEnabled(tenant.tenantId, LOANS_FEATURE_KEY));
    const dues = loansOn
      ? await this.loans.dueForEmployees(
          tenant,
          roster.map((r) => r.employeeId),
          lastDay,
        )
      : new Map<
          string,
          Awaited<ReturnType<AccountsService['dueForEmployees']>> extends Map<
            string,
            infer V
          >
            ? V
            : never
        >();
    const names = await this.employees.namesOf(
      tenant,
      roster.map((r) => r.employeeId),
    );
    const unpaid = await this.unpaidDays(tenant, dto);
    const skipped: Array<{ employeeId: string; reason: string }> = [];
    const runId = await this.tenantDb.withTenantDb(tenant, (conn) =>
      conn.transaction(async (db) => {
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
                    eq(prRun.month, dto.month),
                    eq(prRun.kind, 'supplementary'),
                    eq(prRun.status, 'draft'),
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
            .update(prAdjustment)
            .set({ appliedRunId: null })
            .where(eq(prAdjustment.appliedRunId, existing.id));
        }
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
        const pending = await this.adjustments.pending(db, dto.month);
        const baseline = new Map<string, Baseline>();
        if (kind === 'supplementary') {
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
            const b = baseline.get(slip.employeeId) ?? {
              lines: new Map<string, BaselineLine>(),
              gross: 0n,
              deductions: 0n,
              employer: 0n,
              taxable: 0n,
              tds: 0n,
            };
            let arrears = 0n;
            let recoveries = 0n;
            for (const l of paidLines.filter((x) => x.payslipId === slip.id)) {
              if (EARNING_ADJUSTMENTS.has(l.componentCode))
                arrears += l.amountMinor;
              else if (DEDUCTION_ADJUSTMENTS.has(l.componentCode))
                recoveries += l.amountMinor;
              else {
                const had = b.lines.get(l.componentCode);
                b.lines.set(l.componentCode, {
                  amount: (had?.amount ?? 0n) + l.amountMinor,
                  name: l.componentName,
                  kind: l.kind as ComponentKind,
                });
              }
            }
            b.gross += slip.grossMinor - arrears;
            b.deductions += slip.deductionsMinor - recoveries;
            b.employer += slip.employerMinor;
            b.taxable += slip.taxableMinor - arrears;
            b.tds += slip.tdsMinor;
            baseline.set(slip.employeeId, b);
          }
        }
        const [run] = existing
          ? [existing]
          : await db
              .insert(prRun)
              .values({
                month: dto.month,
                kind,
                supplementsRunId: regular?.id,
                currency: 'XXX',
                roundingMode: s.roundingMode,
                preparedBy: tenant.userId,
              })
              .returning();
        const snapshotKeys = new Map<string, unknown>();
        let cur: string | undefined;
        let totals = { gross: 0n, net: 0n, employer: 0n };
        let written = 0;
        for (const r of roster) {
          const found = await this.structures.inForce(
            db,
            r.employeeId,
            lastDay,
          );
          if (!found) {
            skipped.push({ employeeId: r.employeeId, reason: 'NO_ASSIGNMENT' });
            continue;
          }
          const { assignment, values } = found;
          if (cur && cur !== assignment.currency)
            throw new BadRequestException('One run pays in one currency');
          cur = assignment.currency;
          const inStructure = new Set(
            structLines
              .filter((l) => l.structureId === assignment.structureId)
              .map((l) => l.componentId),
          );
          const comp = comps.filter((c) => inStructure.has(c.id));
          const byId = new Map(comps.map((c) => [c.id, c]));
          const { rules, snapshot } = await this.rules.inForce(
            db,
            s.rulePack,
            lastDay,
            assignment.ptState ?? s.ptState,
          );
          for (const sn of snapshot) snapshotKeys.set(sn.key, sn);
          const mine = pending.filter((a) => a.employeeId === r.employeeId);
          const adj: Adjustment[] = mine.map((a) => ({
            code: ADJUSTMENT_LINE[a.kind].code,
            name: a.reason,
            kind: ADJUSTMENT_LINE[a.kind].kind,
            amountMinor: a.amountMinor,
            taxable: a.taxable,
          }));
          const mineYtd = prior.filter(
            (p) => p.slip.employeeId === r.employeeId,
          );
          const calc = (extra: Adjustment[]) =>
            asRule(() =>
              calculatePayslip({
                currency: currency(assignment.currency),
                mode: s.roundingMode,
                components: comp.map(toDef),
                fixedAmounts: new Map(
                  values.map((v) => [
                    byId.get(v.componentId)!.code,
                    v.amountMinor,
                  ]),
                ),
                month: dto.month,
                daysInMonth: r.daysInMonth,
                activeDays: r.activeDays,
                unpaidDays: unpaid.get(r.employeeId) ?? 0,
                rules,
                adjustments: [...adj, ...extra],
                tds: {
                  regime: (assignment.tdsRegime ?? s.tdsRegime) as
                    'new' | 'old',
                  ytdTaxableMinor: mineYtd.reduce(
                    (t, p) => t + p.slip.taxableMinor,
                    0n,
                  ),
                  ytdWithheldMinor: mineYtd.reduce(
                    (t, p) => t + p.slip.tdsMinor,
                    0n,
                  ),
                  monthsRemaining,
                },
              }),
            );
          let slip = calc([]);
          const recoveries: Array<{
            accountId: string;
            accountNo: string;
            amountMinor: bigint;
          }> = [];
          if (kind === 'regular') {
            let room = slip.netMinor > 0n ? slip.netMinor : 0n;
            for (const d of dues.get(r.employeeId) ?? []) {
              if (room <= 0n) break;
              if (d.currency !== assignment.currency) continue;
              const take = d.dueMinor < room ? d.dueMinor : room;
              recoveries.push({
                accountId: d.accountId,
                accountNo: d.accountNo,
                amountMinor: take,
              });
              room -= take;
            }
            if (recoveries.length) {
              if (!s.loanRecoveryLedgerId)
                throw new ConflictException(
                  'Set the loan recovery ledger in payroll settings first',
                );
              slip = calc([
                {
                  code: LOAN_RECOVERY_CODE,
                  name: 'Loan recovery',
                  kind: 'deduction',
                  amountMinor: recoveries.reduce(
                    (t, x) => t + x.amountMinor,
                    0n,
                  ),
                  taxable: false,
                },
              ]);
            }
          }
          const tds = comp.find((c) => c.statutory === 'tds');
          const tdsNow = tds
            ? (slip.lines.find((l) => l.code === tds.code)?.amountMinor ?? 0n)
            : 0n;
          // A correction carries only the difference from what the month's approved runs already paid.
          const b = baseline.get(r.employeeId);
          let lines = slip.lines;
          let sums = {
            gross: slip.grossMinor,
            deductions: slip.deductionsMinor,
            employer: slip.employerMinor,
            taxable: slip.taxableMinor,
            tds: tdsNow,
          };
          if (kind === 'supplementary') {
            const had = b?.lines ?? new Map<string, BaselineLine>();
            lines = slip.lines.map((l) =>
              EARNING_ADJUSTMENTS.has(l.code) ||
              DEDUCTION_ADJUSTMENTS.has(l.code)
                ? l
                : {
                    ...l,
                    amountMinor:
                      l.amountMinor - (had.get(l.code)?.amount ?? 0n),
                  },
            );
            for (const [code, h] of had)
              if (!slip.lines.some((l) => l.code === code))
                lines.push({
                  code,
                  name: h.name,
                  kind: h.kind,
                  amountMinor: -h.amount,
                  taxable: false,
                  countsInGross: false,
                });
            const gross = slip.grossMinor - (b?.gross ?? 0n);
            const deductions = slip.deductionsMinor - (b?.deductions ?? 0n);
            sums = {
              gross,
              deductions,
              employer: slip.employerMinor - (b?.employer ?? 0n),
              taxable: slip.taxableMinor - (b?.taxable ?? 0n),
              tds: tdsNow - (b?.tds ?? 0n),
            };
            if (lines.every((l) => l.amountMinor === 0n)) {
              skipped.push({ employeeId: r.employeeId, reason: 'NO_CHANGE' });
              continue;
            }
          }
          const net = sums.gross - sums.deductions;
          const [row] = await db
            .insert(prPayslip)
            .values({
              runId: run.id,
              employeeId: r.employeeId,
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
              tdsMinor: sums.tds,
              warnings: slip.warnings,
            })
            .returning({ id: prPayslip.id });
          const adjByCode = (code: string) =>
            mine.find((a) => ADJUSTMENT_LINE[a.kind].code === code);
          const ledgerOf = (code: string) => {
            if (code === LOAN_RECOVERY_CODE)
              return { expense: null, payable: s.loanRecoveryLedgerId };
            const c = comps.find((x) => x.code === code);
            if (c)
              return { expense: c.expenseLedgerId, payable: c.payableLedgerId };
            const a = adjByCode(code);
            return {
              expense: a?.expenseLedgerId ?? null,
              payable: a?.payableLedgerId ?? null,
            };
          };
          const shown = lines.filter((l) => l.amountMinor !== 0n);
          if (shown.length)
            await db.insert(prRunLine).values(
              shown.map((l) => ({
                payslipId: row.id,
                componentCode: l.code,
                componentName: l.name,
                kind: l.kind,
                amountMinor: l.amountMinor,
                currency: assignment.currency,
                expenseLedgerId: ledgerOf(l.code).expense,
                payableLedgerId: ledgerOf(l.code).payable,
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
                currency: assignment.currency,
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
        if (kind === 'supplementary' && !written)
          throw new ConflictException(
            'Nothing to correct: the run already matches',
          );
        await db
          .update(prRun)
          .set({
            currency: cur ?? 'XXX',
            roundingMode: s.roundingMode,
            ruleSnapshot: { rules: [...snapshotKeys.values()], skipped },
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

  /** Posts one journal for the whole run and freezes it. The preparer cannot approve while that rule is on. */
  /** With Attendance on, the draft must have been worked out from the month as it is locked now. */
  private async assertFresh(tenant: TenantContext, id: string) {
    if (!tenant.enabledFeatures.has('attendance')) return;
    const [run] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prRun).where(eq(prRun.id, id)),
    );
    if (run?.status !== 'draft') return;
    const lockedAt = await this.attendance.lockedAt(tenant, run.month);
    if (!lockedAt || lockedAt > run.preparedAt)
      throw new ConflictException(
        `Attendance for ${run.month} changed: lock it and prepare the run again`,
      );
  }

  async approve(tenant: TenantContext, id: string, dto: RunActionDto) {
    await this.assertFresh(tenant, id);
    const posted = await this.postRun(tenant, id, dto);
    // Loan instalments withheld from pay are repaid after the payroll journal is safely committed. A failure here
    // does not undo the approval; the rows stay unapplied and `applyRecoveries` retries them.
    const recoveries = await this.applyRecoveries(tenant, id);
    return { ...posted, recoveries };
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
          narration: `Payroll ${run.month}${run.kind === 'supplementary' ? ' (correction)' : ''}`,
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
            approvedAt: new Date(),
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
        // The repayment may have committed on an earlier attempt whose "applied" mark then failed.
        if (
          !(await this.lifecycle.repaymentRecorded(
            tenant,
            r.loanAccountId,
            key,
          ))
        )
          await this.lifecycle.repay(tenant, r.loanAccountId, {
            date: lastDayOf(run.month),
            amountMinor: r.amountMinor.toString(),
            idempotencyKey: key,
          });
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
  async paymentRows(tenant: TenantContext, runId: string) {
    const run = await this.get(tenant, runId);
    if (run.status === 'draft')
      throw new ConflictException('Approve the run before paying it');
    const due = run.payslips.filter((p) => BigInt(p.netMinor) > 0n);
    const bank = await this.roster.bankDetails(
      tenant,
      due.map((p) => p.employeeId),
    );
    const missing = due.filter((p) => {
      const b = bank.get(p.employeeId);
      return !b?.account || !b.code;
    });
    if (missing.length)
      throw new ConflictException(
        `No bank details for: ${missing.map((p) => p.employeeCode || p.employeeName).join(', ')}`,
      );
    return {
      month: run.month,
      currency: run.currency,
      rows: due.map((p) => ({
        code: p.employeeCode,
        name: p.employeeName,
        account: bank.get(p.employeeId)!.account!,
        bankCode: bank.get(p.employeeId)!.code!,
        netMinor: p.netMinor,
      })),
    };
  }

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
          .set({ status: 'locked', lockedAt: new Date() })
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

const toDef = (c: typeof prComponent.$inferSelect): ComponentDef => ({
  code: c.code,
  name: c.name,
  kind: c.kind as ComponentKind,
  calc: c.calc as ComponentDef['calc'],
  formula: c.formula,
  statutory: c.statutory,
  tags: c.tags,
  taxable: c.taxable,
  countsInGross: c.countsInGross,
  prorate: c.prorate,
});
