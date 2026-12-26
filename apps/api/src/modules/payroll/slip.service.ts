import { PerquisitesService } from './perquisites.service';
import {
  ConflictException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import {
  prAdjustment,
  prComponent,
  prPayslip,
  prRun,
  prRunLine,
  prStructureLine,
  prAssignment,
  prAssignmentValue,
} from './entities/payroll';
import type { PayrollSettingsService } from './payroll-settings.service';
import { currency } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  calculatePayslip,
  WAGE_TAG,
  type Adjustment,
  type ComponentDef,
  type ComponentKind,
  type EngineInput,
  type LineSource,
} from './domain/engine';
import { checkMinimumWage } from './domain/minimum-wage';
import { PayrollRuleError } from './domain/formula';
import { PayrollRulesService } from './rules.service';
import { StructuresService } from './structures.service';
import { serviceYears } from './domain/exit';
import { deductions, rentRelief } from './domain/reliefs';
import { DeclarationsService } from './declarations.service';
import { contributionPeriodStart } from './domain/statutory';
import type { PayLine, Rules } from './domain/engine';
import type { CurrencyCode, RoundingMode } from '../../core/money';
import { exitGratuity } from './gratuity-exit';

const RULE_USERS = [
  {
    name: 'provident fund',
    rules: /^(pf|eps|pf_rounding)$/,
    components: /^(pf|eps|edli)_/,
  },
  { name: 'insurance', rules: /^esi/, components: /^esi_/ },
  { name: 'income tax', rules: /^t(ds|ax)/, components: /^tds$/ },
];

/** Age reached by the end of the tax year (April to March) a month falls in; 0 when not known. */
function ageInTaxYear(dateOfBirth: string | null, month: string) {
  if (!dateOfBirth) return 0;
  const [year, m] = month.split('-').map(Number);
  const [born, bm, bd] = dateOfBirth.split('-').map(Number);
  const end = m >= 4 ? year + 1 : year;
  // Born on 1 April counts as reaching the age the day before.
  return end - born - (bm > 4 || (bm === 4 && bd > 1) ? 1 : 0);
}

/** Days of a month before a date that fall inside an employment stint, out of all the month's employed days. */
function daysBefore(
  stints: { joinedOn: string; leftOn: string | null }[],
  month: string,
  date: string,
) {
  let days = 0;
  let of = 0;
  for (
    let at = new Date(`${month}-01T00:00:00Z`);
    at.toISOString().startsWith(month);
    at.setUTCDate(at.getUTCDate() + 1)
  ) {
    const day = at.toISOString().slice(0, 10);
    if (
      !stints.some((s) => s.joinedOn <= day && (!s.leftOn || day <= s.leftOn))
    )
      continue;
    of += 1;
    if (day < date) days += 1;
  }
  return { days, of };
}

/** How each adjustment kind shows on a payslip. */
export const ADJUSTMENT_LINE: Record<
  string,
  { code: string; kind: 'earning' | 'deduction' }
> = {
  arrear: { code: 'ARREAR', kind: 'earning' },
  reimbursement: { code: 'REIMBURSEMENT', kind: 'earning' },
  recovery: { code: 'RECOVERY', kind: 'deduction' },
  incentive: { code: 'INCENTIVE', kind: 'earning' },
  commission: { code: 'COMMISSION', kind: 'earning' },
  bonus: { code: 'BONUS_PAYOUT', kind: 'earning' },
};
export const LOAN_RECOVERY_CODE = 'LOAN_RECOVERY';

/** What the month's approved runs have already paid one employee, component by component. */
export interface BaselineLine {
  code: string;
  source: LineSource;
  amount: bigint;
  name: string;
  kind: ComponentKind;
}
export interface Baseline {
  lines: Map<string, BaselineLine>;
  gross: bigint;
  deductions: bigint;
  employer: bigint;
  taxable: bigint;
  tds: bigint;
  oneOffTaxable: bigint;
}
/** A recovery of money already handed over, which may wait for a later month's pay. */
const isDeferrable = (a: { source: string | null; kind: string }) =>
  a.kind === 'recovery' && (a.source === 'claim' || a.source === 'weekly');

export const toDef = (c: typeof prComponent.$inferSelect): ComponentDef => ({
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

export const asRule = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PayrollRuleError) throw new BadRequestException(e.message);
    throw e;
  }
};

/** A rule error names the person it is about: one of them stops the whole run. */
const named = <T>(who: string, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof PayrollRuleError)
      throw new BadRequestException(`${who}: ${e.message}`);
    throw e;
  }
};

const MINIMUM_WAGE_NOTES = {
  BELOW_MINIMUM_WAGE: 'The basic wage is below the minimum for the category',
  MINIMUM_WAGE_NOT_SET: 'No minimum wage is entered for the state and category',
  MINIMUM_WAGE_NOT_CHECKED:
    'The basic wage is worked out by a formula and was not checked',
} as const;

/** The agreed basic wage or rate, or null where no fixed amount states it. */
function basicWage(
  values: { componentId: string; amountMinor: bigint }[],
  comps: (typeof prComponent.$inferSelect)[],
) {
  const basic = new Set(
    comps
      .filter((c) => c.calc === 'fixed' && c.tags.includes(WAGE_TAG))
      .map((c) => c.id),
  );
  const own = values.filter((v) => basic.has(v.componentId));
  return own.length ? own.reduce((t, v) => t + v.amountMinor, 0n) : null;
}

/** What a run has read once and every payslip in it is worked out from. */
export interface SlipContext {
  tenant: TenantContext;
  month: string;
  lastDay: string;
  kind: 'regular' | 'supplementary' | 'settlement';
  /** The employment a settlement closes. */
  exit?: { joinedOn: string; leftOn: string; reason?: string };
  settings: Awaited<ReturnType<PayrollSettingsService['read']>>;
  components: (typeof prComponent.$inferSelect)[];
  structureLines: (typeof prStructureLine.$inferSelect)[];
  monthsRemaining: number;
  prior: { run: { month: string }; slip: typeof prPayslip.$inferSelect }[];
  pending: (typeof prAdjustment.$inferSelect)[];
  baseline: Map<string, Baseline>;
  /** Loan money owed by person. A settlement also carries what is not due yet. */
  dues: Map<
    string,
    Array<{
      accountId: string;
      accountNo: string;
      currency: string;
      dueMinor: bigint;
      notDueMinor?: bigint;
    }>
  >;
  unpaid: Map<string, number>;
  overtime: Map<string, NonNullable<EngineInput['overtime']>>;
  shiftDays: Map<string, Record<string, number>>;
  quantity: Map<string, NonNullable<EngineInput['quantity']>>;
  /** Encashments nobody has been paid for yet. */
  encashments: { id: string; employeeId: string; units: number }[];
  names: Map<string, string>;
  departments: Map<string, string | null>;
  branches: Map<string, string | null>;
  /** Further company by branch. */
  entities: Map<string, string>;
}

/** Works out one person's payslip for a run. Reads rules and salary; writes nothing. */
/** What a month's tax was worked from, apart from the pay itself. */
interface KeptTax {
  /** The regime actually used. Absent only on slips saved before it was kept. */
  regime: 'new' | 'old' | null;
  reliefsMinor: string;
  /** The deductions by section, for the annual figures. */
  parts?: Record<string, string>;
  previousIncomeMinor: string;
  previousTdsMinor: string;
}

@Injectable()
export class SlipService {
  constructor(
    private readonly structures: StructuresService,
    private readonly rules: PayrollRulesService,
    private readonly declarations: DeclarationsService,
    private readonly perquisites: PerquisitesService,
  ) {}

  async build(
    db: NodePgDatabase,
    ctx: SlipContext,
    r: {
      employeeId: string;
      daysInMonth: number;
      activeDays: number;
      stints: { joinedOn: string; leftOn: string | null }[];
      dateOfBirth: string | null;
      leaving: boolean;
    },
  ) {
    const {
      lastDay,
      kind,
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
    } = ctx;
    const found = await this.structures.inForce(db, r.employeeId, lastDay);
    if (!found) {
      return { skip: 'NO_ASSIGNMENT' as const };
    }
    const { assignment, values } = found;
    const inStructure = new Set(
      structLines
        .filter((l) => l.structureId === assignment.structureId)
        .map((l) => l.componentId),
    );
    const comp = comps.filter((c) => inStructure.has(c.id));
    const byId = new Map(comps.map((c) => [c.id, c]));
    const { rules, snapshot, outdated } = await this.rules.inForce(
      db,
      s.rulePack,
      lastDay,
      assignment.ptState ?? s.ptState,
    );
    // A correction carries only differences, too little to bear an instalment: those wait for a month's run.
    let mine = pending.filter(
      (a) =>
        a.employeeId === r.employeeId &&
        !(kind === 'supplementary' && isDeferrable(a)),
    );
    const toAdjustment = (a: (typeof mine)[number]): Adjustment => ({
      code: ADJUSTMENT_LINE[a.kind].code,
      name: a.reason,
      kind: ADJUSTMENT_LINE[a.kind].kind,
      amountMinor: a.amountMinor,
      taxable: a.taxable,
      expenseLedgerId: a.expenseLedgerId,
      payableLedgerId: a.payableLedgerId,
    });
    const mineYtd = prior.filter((p) => p.slip.employeeId === r.employeeId);
    const owed = encashments.filter((e) => e.employeeId === r.employeeId);
    const b = baseline.get(r.employeeId);
    const esiCovered = await this.coveredByEsi(
      db,
      r.employeeId,
      ctx.month,
      comps,
      rules,
    );
    const tax = await this.taxInputs(db, {
      employeeId: r.employeeId,
      month: ctx.month,
      kind: ctx.kind,
      settings: s,
      comps,
      rules,
      monthsRemaining: r.leaving ? 1 : monthsRemaining,
      paidSlips: mineYtd,
      currency: currency(assignment.currency),
      mode: s.roundingMode,
    });
    const perquisiteMinor = await this.perquisites.taxable(
      db,
      r.employeeId,
      ctx.month,
    );
    const calc = (extra: Adjustment[]) =>
      named(ctx.names.get(r.employeeId) ?? r.employeeId, () =>
        calculatePayslip({
          currency: currency(assignment.currency),
          mode: s.roundingMode,
          components: comp.map(toDef),
          fixedAmounts: new Map(
            values.map((v) => [byId.get(v.componentId)!.code, v.amountMinor]),
          ),
          month: ctx.month,
          esiCovered,
          pensionExempt: assignment.pensionExempt,
          employedBefore: (date) => daysBefore(r.stints, ctx.month, date),
          daysInMonth: r.daysInMonth,
          activeDays: r.activeDays,
          unpaidDays: unpaid.get(r.employeeId) ?? 0,
          overtime: overtime.get(r.employeeId),
          shiftDays: shiftDays.get(r.employeeId),
          payBasis: assignment.payBasis,
          encashedUnits: owed.reduce((t, e) => t + e.units, 0),
          quantity: quantity.get(r.employeeId),
          rules,
          adjustments: [...mine.map(toAdjustment), ...extra],
          perquisiteMinor,
          tds: {
            regime: (tax.regime ?? assignment.tdsRegime ?? s.tdsRegime) as
              'new' | 'old',
            previousTaxableMinor: tax.previousIncomeMinor,
            previousTdsMinor: tax.previousTdsMinor,
            reliefs: tax.reliefs(
              (tax.regime ?? assignment.tdsRegime ?? s.tdsRegime) as
                'new' | 'old',
            ),
            ytdTaxableMinor: mineYtd.reduce(
              (t, p) => t + p.slip.taxableMinor,
              0n,
            ),
            ytdWithheldMinor: mineYtd.reduce((t, p) => t + p.slip.tdsMinor, 0n),
            monthsRemaining: r.leaving ? 1 : monthsRemaining,
            age: ageInTaxYear(r.dateOfBirth, ctx.month),
            paidOneOffTaxableMinor: b?.oneOffTaxable ?? 0n,
          },
        }),
      );
    let slip = calc([]);
    // An instalment the month cannot bear waits for the next one. A settlement takes it all.
    while (kind === 'regular' && slip.netMinor < 0n) {
      // The largest first, so smaller ones still get through.
      const [biggest] = mine
        .filter(isDeferrable)
        // Wages already in their hand are the last thing to wait.
        .sort(
          (a, b) =>
            Number(a.source === 'weekly') - Number(b.source === 'weekly') ||
            Number(b.amountMinor - a.amountMinor),
        );
      if (!biggest) break;
      mine = mine.filter((a) => a !== biggest);
      slip = calc([]);
    }
    const recoveries: Array<{
      accountId: string;
      accountNo: string;
      amountMinor: bigint;
      prepayMinor: bigint;
    }> = [];
    let shortfall = false;
    if (kind !== 'supplementary') {
      // A settlement can only take from what this run still pays, not from what the month already paid.
      const paid =
        kind === 'settlement' ? (b?.gross ?? 0n) - (b?.deductions ?? 0n) : 0n;
      let room = slip.netMinor > paid ? slip.netMinor - paid : 0n;
      for (const d of dues.get(r.employeeId) ?? []) {
        if (room <= 0n) {
          shortfall ||= kind === 'settlement';
          continue;
        }
        if (d.currency !== assignment.currency) continue;
        const take = d.dueMinor < room ? d.dueMinor : room;
        recoveries.push({
          accountId: d.accountId,
          accountNo: d.accountNo,
          amountMinor: take,
          prepayMinor: 0n,
        });
        room -= take;
        // A settlement also takes what is not due yet, after everything that is.
        const later = d.notDueMinor ?? 0n;
        const early = take === d.dueMinor ? (later < room ? later : room) : 0n;
        const last = recoveries[recoveries.length - 1];
        last.amountMinor += early;
        last.prepayMinor = early;
        room -= early;
        if (take + early < d.dueMinor + later) shortfall = true;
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
            amountMinor: recoveries.reduce((t, x) => t + x.amountMinor, 0n),
            taxable: false,
          },
        ]);
      }
    }
    const tds = comp.find((c) => c.statutory === 'tds');
    const tdsNow = tds
      ? (slip.lines.find((l) => l.code === tds.code)?.amountMinor ?? 0n)
      : 0n;
    let lines = slip.lines;
    let sums = {
      gross: slip.grossMinor,
      deductions: slip.deductionsMinor,
      employer: slip.employerMinor,
      taxable: slip.taxableMinor,
      tds: tdsNow,
    };
    const floor = checkMinimumWage({
      category: assignment.wageCategory,
      basis: assignment.payBasis,
      wageMinor: basicWage(values, comp),
      rule: rules.minimumWage,
    });
    if (floor && kind === 'regular')
      slip.warnings.push({ code: floor, message: MINIMUM_WAGE_NOTES[floor] });
    if (shortfall)
      slip.warnings.push({
        code: 'LOAN_SHORTFALL',
        message: 'The pay does not cover the whole loan balance',
      });
    // A correction or settlement carries only the difference from what the month's approved runs already paid.
    if (kind !== 'regular') {
      const had = b?.lines ?? new Map<string, BaselineLine>();
      const key = (l: { source: string; code: string }) =>
        `${l.source}:${l.code}`;
      lines = slip.lines.map((l) =>
        l.source === 'one_off'
          ? l
          : {
              ...l,
              amountMinor: l.amountMinor - (had.get(key(l))?.amount ?? 0n),
            },
      );
      const now = new Set(slip.lines.map(key));
      for (const [at, h] of had)
        if (!now.has(at))
          lines.push({
            code: h.code,
            source: h.source,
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
    }
    if (ctx.exit) {
      const extra = await this.gratuity(db, {
        employeeId: r.employeeId,
        exit: ctx.exit,
        daysInMonth: r.daysInMonth,
        month: ctx.month,
        assignment,
        components: comp,
        values,
        rules,
        mode: s.roundingMode,
        warnings: slip.warnings,
        lines,
      });
      const total = (of: 'earning' | 'employer') =>
        extra
          .filter((l) => l.kind === of)
          .reduce((t, l) => t + l.amountMinor, 0n);
      lines = [...lines, ...extra];
      sums = {
        ...sums,
        gross: sums.gross + total('earning'),
        employer: sums.employer + total('employer'),
      };
    }
    if (kind !== 'regular' && lines.every((l) => l.amountMinor === 0n))
      return { skip: 'NO_CHANGE' as const };
    // Each rule that is behind matters only to someone whose pay it works on.
    const behind = [...outdated, ...(rules.pfRounding ? [] : ['pf_rounding'])];
    const stale = RULE_USERS.filter(
      (u) =>
        behind.some((k) => u.rules.test(k)) &&
        comp.some((c) => u.components.test(c.statutory ?? '')),
    ).map((u) => u.name);
    if (tax.rentUnused)
      slip.warnings.push({
        code: 'NO_RENT_ALLOWANCE',
        message:
          'Rent is declared but no component is tagged as the rent allowance',
      });
    if (stale.length)
      slip.warnings.push({
        code: 'RULES_OUTDATED',
        message: `The ${stale.join(' and ')} rules are older than the law: install the payroll rules`,
      });
    return {
      assignment,
      slip,
      lines,
      sums,
      inputs: {
        departmentId: ctx.departments.get(r.employeeId) ?? null,
        branchId: ctx.branches.get(r.employeeId) ?? null,
        payBasis: assignment.payBasis,
        quantity: quantity.get(r.employeeId),
        overtime: overtime.get(r.employeeId),
        // Kept so that a later correction of this month uses what the month was taxed with.
        tax: {
          regime: (tax.regime ?? assignment.tdsRegime ?? s.tdsRegime) as
            'new' | 'old',
          reliefsMinor: String(slip.reliefs?.totalMinor ?? 0n),
          parts: {
            ...Object.fromEntries(
              Object.entries(slip.reliefs?.parts ?? {}).map(([k, v]) => [
                k,
                String(v),
              ]),
            ),
            standard_deduction:
              rules.tds?.regimes[
                (tax.regime ?? assignment.tdsRegime ?? s.tdsRegime) as
                  'new' | 'old'
              ]?.standardDeductionMinor ?? '0',
          },
          previousIncomeMinor: String(tax.previousIncomeMinor ?? 0n),
          previousTdsMinor: String(tax.previousTdsMinor ?? 0n),
        } satisfies KeptTax,
        shiftDays: shiftDays.get(r.employeeId),
        // Text, because jsonb holds no bigint.
        pfWages: slip.pfWages && {
          epfMinor: String(slip.pfWages.epfMinor),
          epsMinor: String(slip.pfWages.epsMinor),
          edliMinor: String(slip.pfWages.edliMinor),
        },
        esiWages:
          slip.esiWageMinor === undefined
            ? undefined
            : {
                wageMinor: String(slip.esiWageMinor),
                days: slip.payableDays,
              },
      },
      componentIds: inStructure,
      recoveries,
      mine,
      owed,
      snapshot,
    };
  }

  /** What a declaration changes about this month's tax. */
  private async taxInputs(
    db: NodePgDatabase,
    input: {
      employeeId: string;
      month: string;
      kind: string;
      settings: { fyStartMonth: number; proofCutoffMonth: number | null };
      comps: (typeof prComponent.$inferSelect)[];
      rules: Rules;
      monthsRemaining: number;
      currency: CurrencyCode;
      mode: RoundingMode;
      paidSlips: {
        run: { month: string };
        slip: typeof prPayslip.$inferSelect;
      }[];
    },
  ) {
    const [year, m] = input.month.split('-').map(Number);
    const taxYear = m >= input.settings.fyStartMonth ? year : year - 1;
    const claims = await this.declarations.claims(
      db,
      input.employeeId,
      taxYear,
      input.month,
      input.settings,
    );
    const rule = input.rules.taxReliefs;
    // A correction is taxed with what the month was first taxed with: tax already paid over is not undone.
    let kept: KeptTax | undefined;
    if (input.kind === 'supplementary') {
      const [first] = await db
        .select({ inputs: prPayslip.inputs })
        .from(prPayslip)
        .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
        .where(
          and(
            eq(prPayslip.employeeId, input.employeeId),
            eq(prRun.month, input.month),
            inArray(prRun.status, ['approved', 'locked']),
          ),
        )
        .orderBy(asc(prRun.approvedAt))
        .limit(1);
      // A month paid before these were saved was taxed with no claims.
      if (first)
        kept = (first.inputs as { tax?: KeptTax }).tax ?? {
          regime: null,
          reliefsMinor: '0',
          previousIncomeMinor: '0',
          previousTdsMinor: '0',
        };
    }
    const lines = input.paidSlips.length
      ? await db
          .select()
          .from(prRunLine)
          .where(
            inArray(
              prRunLine.payslipId,
              input.paidSlips.map((p) => p.slip.id),
            ),
          )
      : [];
    const codes = (pick: (c: (typeof input.comps)[number]) => boolean) =>
      new Set(input.comps.filter(pick).map((c) => c.code));
    const monthOf = new Map(
      input.paidSlips.map((p) => [p.slip.id, p.run.month]),
    );
    const sum = (set: Set<string>, month?: string) =>
      lines.reduce(
        (t, l) =>
          set.has(l.componentCode) &&
          (!month || monthOf.get(l.payslipId) === month)
            ? t + l.amountMinor
            : t,
        0n,
      );
    return {
      regime: kept ? kept.regime : (claims?.regime ?? null),
      previousIncomeMinor: kept
        ? BigInt(kept.previousIncomeMinor)
        : claims?.previousIncomeMinor,
      previousTdsMinor: kept
        ? BigInt(kept.previousTdsMinor)
        : claims?.previousTdsMinor,
      rentUnused:
        !!rule &&
        !!claims &&
        claims.rent(input.month) !== undefined &&
        !input.comps.some((c) => c.tags.includes(rule.hra.tag)),
      reliefs: (regime: 'new' | 'old') =>
        !rule || !rule.regimes.includes(regime)
          ? undefined
          : (now: {
              fundMinor: bigint;
              professionalTaxMinor: bigint;
              allowanceTagged: (tag: string) => bigint;
              wageMinor: bigint;
            }) => {
              if (kept) {
                const { standard_deduction: _, ...parts } = kept.parts ?? {};
                return {
                  totalMinor: BigInt(kept.reliefsMinor),
                  parts: Object.fromEntries(
                    Object.entries(parts).map(([k, v]) => [k, BigInt(v)]),
                  ),
                };
              }
              const left = BigInt(input.monthsRemaining);
              const fund =
                sum(codes((c) => c.statutory === 'pf_employee')) +
                now.fundMinor * left;
              const professional = rule.professionalTax
                ? sum(codes((c) => c.statutory === 'pt')) +
                  now.professionalTaxMinor * left
                : 0n;
              const allowance = codes(
                (c) => c.tags.includes(rule.hra.tag) && c.taxable,
              );
              const wage = codes(
                (c) => c.kind === 'earning' && c.tags.includes(WAGE_TAG),
              );
              const paidMonths = [
                ...new Set(input.paidSlips.map((p) => p.run.month)),
              ].map((month) => ({
                month,
                allowanceMinor: sum(allowance, month),
                wageMinor: sum(wage, month),
              }));
              const toCome = Array.from(
                { length: input.monthsRemaining },
                (_, i) => ({
                  month: new Date(Date.UTC(year, m - 1 + i, 1))
                    .toISOString()
                    .slice(0, 7),
                  allowanceMinor: now.allowanceTagged(rule.hra.tag),
                  wageMinor: now.wageMinor,
                }),
              );
              const rented = [...paidMonths, ...toCome].flatMap((x) => {
                const rent = claims?.rent(x.month);
                return rent ? [{ ...x, ...rent }] : [];
              });
              const claimed = deductions(
                rule,
                claims?.items ?? new Map(),
                fund,
              );
              const rentExempt = rentRelief(
                rented,
                rule.hra,
                input.currency,
                input.mode,
              );
              return {
                totalMinor: claimed.totalMinor + professional + rentExempt,
                parts: {
                  ...claimed.parts,
                  ...(professional && { professional_tax: professional }),
                  ...(rentExempt && { hra: rentExempt }),
                },
              };
            },
    };
  }

  /** Whether ESI was contributed for them earlier in the contribution period this month belongs to. */
  private async coveredByEsi(
    db: NodePgDatabase,
    employeeId: string,
    month: string,
    components: (typeof prComponent.$inferSelect)[],
    rules: Rules,
  ) {
    const codes = components
      .filter((c) => c.statutory?.startsWith('esi_'))
      .map((c) => c.code);
    if (!codes.length) return false;
    if (!rules.esiPeriod)
      throw new ConflictException(
        'Install the payroll rules first: ESI contribution period',
      );
    // Net of corrections: a month whose contribution was reversed gives no cover.
    const [{ paid }] = await db
      .select({
        paid: sql<string>`coalesce(sum(${prRunLine.amountMinor}), 0)`,
      })
      .from(prRunLine)
      .innerJoin(prPayslip, eq(prPayslip.id, prRunLine.payslipId))
      .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
      .where(
        and(
          eq(prPayslip.employeeId, employeeId),
          inArray(prRun.status, ['approved', 'locked']),
          inArray(prRunLine.componentCode, codes),
          gte(
            prRun.month,
            contributionPeriodStart(month, rules.esiPeriod.startMonths),
          ),
          lt(prRun.month, month),
        ),
      );
    return BigInt(paid) > 0n;
  }

  /** The gratuity lines of a settlement, worked on the full month's wage as payroll itself would work it out. */
  private async gratuity(
    db: NodePgDatabase,
    input: {
      employeeId: string;
      exit: { joinedOn: string; leftOn: string; reason?: string };
      month: string;
      daysInMonth: number;
      assignment: typeof prAssignment.$inferSelect;
      components: (typeof prComponent.$inferSelect)[];
      values: (typeof prAssignmentValue.$inferSelect)[];
      rules: Rules;
      mode: RoundingMode;
      warnings: { code: string; message: string }[];
      lines: PayLine[];
    },
  ): Promise<PayLine[]> {
    const { rules, exit, assignment, components } = input;
    const accrual = components.find((c) => c.statutory === 'gratuity');
    const served = serviceYears(exit.joinedOn, exit.leftOn, 0).completed;
    if (exit.reason && !rules.gratuityWaiver)
      throw new ConflictException(
        'Install the payroll rules first: gratuity_waiver',
      );
    const waived = !!rules.gratuityWaiver?.reasons.includes(exit.reason ?? '');
    const eligible =
      !!rules.gratuity && (waived || served >= rules.gratuity.minYears);
    if (!accrual) {
      if (eligible)
        input.warnings.push({
          code: 'GRATUITY_NOT_SET_UP',
          message:
            'They have the service for gratuity but their structure has no gratuity component',
        });
      return [];
    }
    if (eligible && assignment.payBasis !== 'monthly')
      throw new ConflictException(
        'Gratuity for daily or hourly pay is not worked out yet: enter it as an arrear',
      );
    const byId = new Map(components.map((c) => [c.id, c]));
    const full = calculatePayslip({
      currency: currency(assignment.currency),
      mode: input.mode,
      // Only what the wage itself is made of; statutory components are worked on it, not part of it.
      components: components.filter((c) => c.calc !== 'statutory').map(toDef),
      fixedAmounts: new Map(
        input.values
          .filter((v) => byId.has(v.componentId))
          .map((v) => [byId.get(v.componentId)!.code, v.amountMinor]),
      ),
      month: input.month,
      daysInMonth: input.daysInMonth,
      activeDays: input.daysInMonth,
      unpaidDays: 0,
      rules,
      tds: {
        regime: 'new',
        ytdTaxableMinor: 0n,
        ytdWithheldMinor: 0n,
        monthsRemaining: 1,
      },
    });
    const wage = new Set(
      components
        .filter((c) => c.kind === 'earning' && c.tags.includes(WAGE_TAG))
        .map((c) => c.code),
    );
    return exitGratuity(db, {
      waived,
      employeeId: input.employeeId,
      ...exit,
      wageMinor: full.lines
        .filter((l) => wage.has(l.code))
        .reduce((t, l) => t + l.amountMinor, 0n),
      currency: currency(assignment.currency),
      mode: input.mode,
      rules,
      accrual,
      lines: input.lines,
    });
  }
}
