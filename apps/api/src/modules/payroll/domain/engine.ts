import type { MinimumWage } from './minimum-wage';
import type { Reliefs } from './reliefs';
import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';
import {
  OVERTIME_COUNTS,
  SHIFT_ALLOWANCE_COUNTS,
  type BonusRule,
  type CommissionRule,
  type EsiRule,
  type GratuityExitRule,
  type GratuityWaiverRule,
  type BonusPaymentRule,
  type ComplianceDuesRule,
  type GratuityRule,
  type EsiPeriodRule,
  type PfRoundingRule,
  type TaxReliefRule,
  type TdsReturnRule,
  type SettlementDeadlineRule,
  type LwfRule,
  type StatutoryCounts,
  type OvertimeRule,
  type EncashmentRule,
  type ShiftAllowanceRule,
  type EpsRule,
  type PfRule,
  type Slab,
  type TdsRule,
} from '../rules/presets';
import {
  PayrollRuleError,
  dependencyOrder,
  evaluate,
  parseFormula,
  referencesOf,
  type Expr,
} from './formula';
import {
  bonusAccrual,
  esi,
  gratuityAccrual,
  lwf,
  pf,
  cappedWage,
  toUnit,
  pfCharge,
  professionalTax,
} from './statutory';
import { monthlyWithholding } from './tds';

export type ComponentKind = 'earning' | 'deduction' | 'employer';
export type ComponentCalc = 'fixed' | 'formula' | 'statutory';

export interface ComponentDef {
  code: string;
  name: string;
  kind: ComponentKind;
  calc: ComponentCalc;
  formula: string | null;
  /** pf_employee, pf_employer, esi_employee, esi_employer, pt, lwf_employee, lwf_employer, bonus, gratuity, tds */
  statutory: string | null;
  tags: string[];
  taxable: boolean;
  countsInGross: boolean;
  /** Pay for the days worked only. */
  prorate: boolean;
}

export interface Rules {
  minimumWage?: MinimumWage;
  pf?: PfRule;
  eps?: EpsRule;
  esi?: EsiRule;
  pt?: Slab[];
  lwf?: LwfRule;
  bonus?: BonusRule;
  commission?: CommissionRule;
  gratuity?: GratuityRule;
  gratuityExit?: GratuityExitRule;
  gratuityWaiver?: GratuityWaiverRule;
  bonusPayment?: BonusPaymentRule;
  complianceDues?: ComplianceDuesRule;
  settlementDeadline?: SettlementDeadlineRule;
  esiPeriod?: EsiPeriodRule;
  pfRounding?: PfRoundingRule;
  taxReliefs?: TaxReliefRule;
  tdsReturn?: TdsReturnRule;
  /** The ceilings in force earlier in a month in which they changed. */
  pfEarlier?: { on: string; rule: PfRule };
  epsEarlier?: { on: string; rule: EpsRule };
  tds?: TdsRule;
  overtime?: OvertimeRule;
  encashment?: EncashmentRule;
  shiftAllowance?: ShiftAllowanceRule;
}

export interface EngineInput {
  currency: CurrencyCode;
  mode: RoundingMode;
  components: ComponentDef[];
  /** Full-month amount per fixed component, from the employee's assignment. */
  fixedAmounts: ReadonlyMap<string, bigint>;
  /** `YYYY-MM` */
  month: string;
  daysInMonth: number;
  /** Days of the month inside an employment stint (People `activeDays`). */
  activeDays: number;
  /** Contributed to ESI earlier in this contribution period. */
  esiCovered?: boolean;
  /** Outside the pension scheme: nothing goes there, and the employer's share stays whole. */
  pensionExempt?: boolean;
  /** Days paid that fell before a ceiling changed inside this month, by the date it changed. */
  employedBefore?: (date: string) => { days: number; of: number };
  /** Unpaid leave entered on the run. */
  unpaidDays: number;
  rules: Rules;
  /** Overtime worked and approved, by the kind of day. */
  overtime?: {
    workingMinutes: number;
    weeklyOffMinutes: number;
    holidayMinutes: number;
  };
  /** For a rate per day or per hour, what the locked attendance month counted. */
  payBasis?: 'monthly' | 'daily' | 'hourly';
  quantity?: {
    paidDayUnits: number;
    regularMinutes: number;
    untrackedDays?: number;
  };
  /** Leave encashed and not yet paid, in thousandths of a day. */
  encashedUnits?: number;
  /** Days worked on each shift. */
  shiftDays?: Record<string, number>;
  /** Arrears (extra pay) and recoveries (loan or advance instalments) entered for this month. */
  adjustments?: Adjustment[];
  /** Benefits in kind this month, less what was recovered: taxed, never paid. */
  perquisiteMinor?: bigint;
  tds: {
    regime: 'new' | 'old';
    ytdTaxableMinor: bigint;
    ytdWithheldMinor: bigint;
    monthsRemaining: number;
    age?: number;
    /** What an earlier employer paid and withheld in the same tax year. */
    previousTaxableMinor?: bigint;
    previousTdsMinor?: bigint;
    /** The year's deductions, worked from what this month itself comes to. */
    reliefs?: (month: {
      fundMinor: bigint;
      professionalTaxMinor: bigint;
      allowanceTagged: (tag: string) => bigint;
      wageMinor: bigint;
    }) => Reliefs;
    /** One-off pay of this month already paid, and taxed, by an earlier run. */
    paidOneOffTaxableMinor?: bigint;
  };
}

export interface Adjustment {
  expenseLedgerId?: string | null;
  payableLedgerId?: string | null;
  code: string;
  name: string;
  kind: 'earning' | 'deduction';
  amountMinor: bigint;
  taxable: boolean;
}

export type LineSource = 'component' | 'computed' | 'one_off';

export interface PayLine {
  /** Component and computed lines are netted by a correction run; one-off pay is not. */
  source: LineSource;
  expenseLedgerId?: string | null;
  payableLedgerId?: string | null;
  code: string;
  name: string;
  kind: ComponentKind;
  amountMinor: bigint;
  taxable: boolean;
  countsInGross: boolean;
}
export interface PfWages {
  epfMinor: bigint;
  epsMinor: bigint;
  edliMinor: bigint;
}

export interface Payslip {
  pfWages?: PfWages;
  /** What state insurance was worked on, when the person is in it. */
  esiWageMinor?: bigint;
  /** Deductions allowed for the year when this month's tax was worked out. */
  reliefs?: Reliefs;
  lines: PayLine[];
  payableDays: number;
  grossMinor: bigint;
  deductionsMinor: bigint;
  employerMinor: bigint;
  netMinor: bigint;
  taxableMinor: bigint;
  /** The part of it from pay that will not repeat (arrears, incentives, encashment). */
  oneOffTaxableMinor: bigint;
  warnings: Array<{ code: string; message: string }>;
}

/** The tag a component carries when it is part of the wage statutory contributions are worked on. */
export const WAGE_TAG = 'basic';
export const OVERTIME_CODE = 'OVERTIME';
export const ENCASHMENT_CODE = 'ENCASHMENT';
export const SHIFT_ALLOWANCE_CODE = 'SHIFT_ALLOWANCE';

const need = <T>(rule: T | undefined, name: string): T => {
  if (!rule)
    throw new PayrollRuleError(`No ${name} rule is in force for this month`);
  return rule;
};

/**
 * One employee's pay for one month. Fixed and formula components first, in dependency order (each rounded once, at
 * the component); then statutory components, which read the gross and wage the earnings made; then income tax, which
 * reads the taxable pay. Nothing here reads a clock or a database.
 */
export function calculatePayslip(input: EngineInput): Payslip {
  const { currency: cur, mode } = input;
  const monthNumber = Number(input.month.slice(5, 7));
  const worked = Math.min(input.activeDays, input.daysInMonth);
  const basis = input.payBasis ?? 'monthly';
  if (basis !== 'monthly' && !input.quantity)
    throw new PayrollRuleError(
      'Daily and hourly pay needs a locked attendance month',
    );
  const paidDays = (input.quantity?.paidDayUnits ?? 0) / 1000;
  const payableDays =
    basis === 'monthly' ? Math.max(0, worked - input.unpaidDays) : paidDays;
  // Days can be fractions (unpaid half days or hours), so the share is taken in thousandths.
  // What a fixed amount is multiplied by: the part of the month, or the days or hours worked.
  const share =
    basis === 'hourly'
      ? new Rational(BigInt(input.quantity!.regularMinutes), 60n)
      : new Rational(
          BigInt(Math.round(payableDays * 1000)),
          BigInt((basis === 'daily' ? 1 : input.daysInMonth) * 1000),
        );
  const warnings: Payslip['warnings'] = [];
  if (basis !== 'monthly' && input.quantity!.untrackedDays)
    warnings.push({
      code: 'UNTRACKED_DAYS',
      message: `${input.quantity!.untrackedDays} days were not tracked and are not paid`,
    });
  const amounts = new Map<string, bigint>();
  const byCode = new Map(input.components.map((c) => [c.code, c]));

  const parsed = new Map<string, Expr>();
  for (const c of input.components)
    if (c.calc === 'formula') {
      if (!c.formula) throw new PayrollRuleError(`${c.code} has no formula`);
      parsed.set(c.code, parseFormula(c.formula));
    }
  const direct = input.components.filter((c) => c.calc !== 'statutory');
  const order = dependencyOrder(
    direct.map((c) => ({
      code: c.code,
      refs: parsed.has(c.code) ? referencesOf(parsed.get(c.code)!) : [],
    })),
  );
  // Fixed and formula amounts for a share of the month; overtime needs the whole month's rate.
  const evaluateAll = (
    of: Rational,
    into: Map<string, bigint>,
  ): Map<string, bigint> => {
    for (const code of order) {
      const c = byCode.get(code)!;
      if (c.calc === 'fixed') {
        const full = input.fixedAmounts.get(code) ?? 0n;
        into.set(
          code,
          c.prorate ? round(mul(money(full, cur), of), mode).minor : full,
        );
      } else {
        const vars = new Map<string, Rational>(
          [...into].map(([k, v]) => [k, new Rational(v)]),
        );
        const value = evaluate(parsed.get(code)!, vars);
        into.set(code, round({ value, currency: cur }, mode).minor);
      }
    }

    return into;
  };
  evaluateAll(share, amounts);

  const sum = (pred: (c: ComponentDef) => boolean) =>
    input.components
      .filter((c) => c.kind === 'earning' && pred(c) && amounts.has(c.code))
      .reduce((s, c) => s + amounts.get(c.code)!, 0n);
  const gross = sum((c) => c.countsInGross);
  // ESI cover goes by the wage for a whole month: a part month must not pull someone in.
  let esiGross = gross;
  if (basis === 'monthly') {
    const full = evaluateAll(new Rational(1n), new Map());
    esiGross = input.components
      .filter((c) => c.kind === 'earning' && c.countsInGross)
      .reduce((t, c) => t + (full.get(c.code) ?? 0n), 0n);
  }
  const wage = sum((c) => c.tags.includes(WAGE_TAG));
  // Statutory wages and eligibility read the regular pay; arrears do not move PF, ESI or the professional tax slab.
  const taxableRegular = sum((c) => c.taxable);
  function shiftAllowancePay(): bigint {
    const rates = input.rules.shiftAllowance?.perDayMinor;
    if (!rates) return 0n;
    let total = 0n;
    for (const [shiftId, days] of Object.entries(input.shiftDays ?? {})) {
      const rate = rates[shiftId];
      if (rate === undefined) continue;
      if (!/^\d+$/.test(rate))
        throw new PayrollRuleError(
          'A shift allowance is a whole number of minor units',
        );
      total += BigInt(rate) * BigInt(days);
    }
    return total;
  }
  /** The wage for a whole month, or one day's or hour's rate: never cut for days missed. */
  function fullWage(): bigint {
    const full = evaluateAll(new Rational(1n), new Map());
    const wage = input.components
      .filter((c) => c.tags.includes(WAGE_TAG) && c.kind === 'earning')
      .reduce((t, c) => t + (full.get(c.code) ?? 0n), 0n);
    // Pricing from nothing would pay nothing and mark it paid.
    if (!wage)
      throw new PayrollRuleError(
        `No earning tagged "${WAGE_TAG}" has an amount to work a rate from`,
      );
    return wage;
  }
  function encashmentPay(): bigint {
    if (!input.encashedUnits) return 0n;
    const rule = need(input.rules.encashment, 'leave encashment');
    const hours = BigInt(rule.hoursPerDay ?? 0);
    if (basis === 'hourly' && !hours)
      throw new PayrollRuleError(
        'The leave encashment rule needs hours per day',
      );
    const factor =
      basis === 'hourly'
        ? new Rational(BigInt(input.encashedUnits) * hours, 1000n)
        : new Rational(
            BigInt(input.encashedUnits),
            1000n * (basis === 'daily' ? 1n : BigInt(rule.divisorDays)),
          );
    return round(mul(money(fullWage(), cur), factor), mode).minor;
  }
  function overtimePay(): bigint {
    const ot = input.overtime;
    if (!ot) return 0n;
    const minutes = ot.workingMinutes + ot.weeklyOffMinutes + ot.holidayMinutes;
    if (!minutes) return 0n;
    const rule = need(input.rules.overtime, 'overtime');
    const rate = fullWage();
    const weighted =
      BigInt(ot.workingMinutes) * BigInt(rule.workingBp) +
      BigInt(ot.weeklyOffMinutes) * BigInt(rule.weeklyOffBp) +
      BigInt(ot.holidayMinutes) * BigInt(rule.holidayBp);
    // How many minutes the rate covers.
    const hours = {
      monthly: rule.divisorDays * rule.hoursPerDay,
      daily: rule.hoursPerDay,
      hourly: 1,
    }[basis];
    const perMinute = BigInt(hours) * 60n;
    return round(
      mul(money(rate, cur), new Rational(weighted, perMinute * 10_000n)),
      mode,
    ).minor;
  }
  const adj = input.adjustments ?? [];
  const adjTotal = (k: Adjustment['kind'], taxableOnly = false) =>
    adj
      .filter((a) => a.kind === k && (!taxableOnly || a.taxable))
      .reduce((t, a) => t + a.amountMinor, 0n);
  const overtime = overtimePay();
  // Pay that will not repeat every month is taxed once, not projected over the rest of the year.
  const allowance = shiftAllowancePay();
  const encashment = encashmentPay();
  const oneOff =
    adjTotal('earning', true) +
    overtime +
    allowance +
    encashment +
    (input.perquisiteMinor ?? 0n);
  const taxableBefore = taxableRegular + oneOff;
  const extra = (base: keyof StatutoryCounts) =>
    ((input.rules.overtime?.counts ?? OVERTIME_COUNTS)[base] ? overtime : 0n) +
    ((input.rules.shiftAllowance?.counts ?? SHIFT_ALLOWANCE_COUNTS)[base]
      ? allowance
      : 0n);

  const before = (on: string | undefined, ceilingMinor: string | undefined) =>
    on && ceilingMinor && input.employedBefore
      ? { ceilingMinor, ...input.employedBefore(on) }
      : undefined;
  const earlier = {
    pf: before(
      input.rules.pfEarlier?.on,
      input.rules.pfEarlier?.rule.wageCeilingMinor,
    ),
    pension: before(
      input.rules.epsEarlier?.on,
      input.rules.epsEarlier?.rule.pensionCeilingMinor,
    ),
    edli: before(
      input.rules.epsEarlier?.on,
      input.rules.epsEarlier?.rule.edliCeilingMinor,
    ),
  };

  const unit = BigInt(input.rules.pfRounding?.unitMinor ?? '1');
  // The wages the provident fund return reports, kept beside the amounts worked on them.
  let pfWages: PfWages | undefined;
  let esiWageMinor: bigint | undefined;
  if (input.rules.pf) {
    const rule = input.rules.pf;
    const base = wage + extra('pf');
    const has = (s: string) => input.components.some((x) => x.statutory === s);
    const upTo = (ceiling: string, part?: typeof earlier.pf) =>
      cappedWage(base, ceiling, cur, mode, part);
    if (has('pf_employee'))
      pfWages = {
        epfMinor: rule.contributeOnActual
          ? base
          : upTo(rule.wageCeilingMinor, earlier.pf),
        epsMinor:
          input.rules.eps && has('eps_employer') && !input.pensionExempt
            ? upTo(input.rules.eps.pensionCeilingMinor, earlier.pension)
            : 0n,
        edliMinor:
          input.rules.eps && has('edli_employer')
            ? upTo(input.rules.eps.edliCeilingMinor, earlier.edli)
            : 0n,
      };
  }

  for (const c of input.components.filter((x) => x.calc === 'statutory')) {
    let amount = 0n;
    let warn: string | undefined;
    const r = input.rules;
    switch (c.statutory) {
      case 'pf_employee':
      case 'pf_employer': {
        const s = pf(
          wage + extra('pf'),
          need(r.pf, 'pf'),
          c.statutory === 'pf_employee' ? 'employee' : 'employer',
          cur,
          mode,
          earlier.pf,
        );
        [amount, warn] = [toUnit(s.amountMinor, unit), s.warning];
        // With a pension component, the employer's share is what is left of its total, so the two always add up.
        if (
          c.statutory === 'pf_employer' &&
          !input.pensionExempt &&
          input.components.some((x) => x.statutory === 'eps_employer')
        )
          amount -= toUnit(
            pfCharge(
              wage + extra('pf'),
              need(r.pf, 'pf'),
              need(r.eps, 'eps'),
              'pension',
              cur,
              mode,
              earlier,
            ).amountMinor,
            unit,
          );
        break;
      }
      case 'eps_employer':
      case 'edli_employer':
      case 'pf_admin':
        if (c.statutory === 'eps_employer' && input.pensionExempt) {
          amount = 0n;
          break;
        }
        amount = pfCharge(
          wage + extra('pf'),
          need(r.pf, 'pf'),
          need(r.eps, 'eps'),
          c.statutory === 'eps_employer'
            ? 'pension'
            : c.statutory === 'edli_employer'
              ? 'edli'
              : 'admin',
          cur,
          mode,
          earlier,
        ).amountMinor;
        amount = toUnit(amount, unit);
        break;
      case 'esi_employee':
      case 'esi_employer': {
        const s = esi(
          gross + extra('esiContribution'),
          need(r.esi, 'esi'),
          c.statutory === 'esi_employee' ? 'employee' : 'employer',
          cur,
          mode,
          esiGross + extra('esiEligibility'),
          input.esiCovered,
        );
        [amount, warn] = [s.amountMinor, s.warning];
        if (warn !== 'ESI_NOT_ELIGIBLE')
          esiWageMinor = gross + extra('esiContribution');
        break;
      }
      case 'pt':
        amount =
          payableDays > 0
            ? professionalTax(gross + extra('pt'), need(r.pt, 'pt'))
            : 0n;
        break;
      case 'lwf_employee':
      case 'lwf_employer':
        amount =
          payableDays > 0
            ? lwf(
                monthNumber,
                need(r.lwf, 'lwf'),
                c.statutory === 'lwf_employee' ? 'employee' : 'employer',
              )
            : 0n;
        break;
      case 'bonus': {
        const s = bonusAccrual(wage, gross, need(r.bonus, 'bonus'), cur, mode);
        [amount, warn] = [s.amountMinor, s.warning];
        break;
      }
      case 'gratuity':
        amount = gratuityAccrual(wage, need(r.gratuity, 'gratuity'), cur, mode);
        break;
      case 'tds':
        break; // after everything else, below
      default:
        throw new PayrollRuleError(
          `Unknown statutory component ${String(c.statutory)}`,
        );
    }
    if (c.statutory !== 'tds') amounts.set(c.code, amount);
    if (warn) warnings.push({ code: warn, message: `${c.code}: ${warn}` });
  }

  const sumOf = (statutory: string) =>
    input.components
      .filter((x) => x.statutory === statutory)
      .reduce((t, x) => t + (amounts.get(x.code) ?? 0n), 0n);
  let reliefs: Reliefs | undefined;
  if (input.components.some((x) => x.statutory === 'tds'))
    reliefs = input.tds.reliefs?.({
      fundMinor: sumOf('pf_employee'),
      professionalTaxMinor: sumOf('pt'),
      // Only pay that is taxed can be relieved of tax.
      allowanceTagged: (tag) => sum((c) => c.tags.includes(tag) && c.taxable),
      wageMinor: wage,
    });

  for (const c of input.components.filter((x) => x.statutory === 'tds')) {
    const regime = need(input.rules.tds, 'tds').regimes[input.tds.regime];
    amounts.set(
      c.code,
      monthlyWithholding(
        {
          ytdTaxableMinor:
            input.tds.ytdTaxableMinor + (input.tds.previousTaxableMinor ?? 0n),
          reliefsMinor: reliefs?.totalMinor,
          currentTaxableMinor: taxableRegular,
          oneOffTaxableMinor: oneOff + (input.tds.paidOneOffTaxableMinor ?? 0n),
          monthsRemaining: input.tds.monthsRemaining,
          ytdWithheldMinor:
            input.tds.ytdWithheldMinor + (input.tds.previousTdsMinor ?? 0n),
          age: input.tds.age,
        },
        regime,
        cur,
        mode,
      ),
    );
  }

  const lines: PayLine[] = input.components.map((c) => ({
    source: 'component' as const,
    code: c.code,
    name: c.name,
    kind: c.kind,
    amountMinor: amounts.get(c.code) ?? 0n,
    taxable: c.taxable,
    countsInGross: c.countsInGross,
  }));
  for (const a of adj)
    lines.push({
      source: 'one_off',
      expenseLedgerId: a.expenseLedgerId,
      payableLedgerId: a.payableLedgerId,
      code: a.code,
      name: a.name,
      kind: a.kind,
      amountMinor: a.amountMinor,
      taxable: a.taxable,
      countsInGross: a.kind === 'earning',
    });
  if (overtime)
    lines.push({
      source: 'computed',
      code: OVERTIME_CODE,
      name: 'Overtime',
      kind: 'earning',
      amountMinor: overtime,
      taxable: true,
      countsInGross: true,
    });
  if (allowance)
    lines.push({
      source: 'computed',
      code: SHIFT_ALLOWANCE_CODE,
      name: 'Shift allowance',
      kind: 'earning',
      amountMinor: allowance,
      taxable: true,
      countsInGross: true,
    });
  if (encashment)
    lines.push({
      source: 'one_off',
      code: ENCASHMENT_CODE,
      name: 'Leave encashment',
      kind: 'earning',
      amountMinor: encashment,
      taxable: true,
      countsInGross: true,
    });
  const total = (k: ComponentKind, only?: (l: PayLine) => boolean) =>
    lines
      .filter((l) => l.kind === k && (only ? only(l) : true))
      .reduce((s, l) => s + l.amountMinor, 0n);
  const deductions = total('deduction');
  const grossPaid =
    gross + adjTotal('earning') + overtime + allowance + encashment;
  const net = grossPaid - deductions;
  if (net < 0n)
    warnings.push({
      code: 'NEGATIVE_NET',
      message: 'Deductions exceed gross pay',
    });
  return {
    lines,
    pfWages,
    esiWageMinor,
    reliefs,
    payableDays,
    grossMinor: grossPaid,
    deductionsMinor: deductions,
    employerMinor: total('employer'),
    netMinor: net,
    taxableMinor: taxableBefore,
    oneOffTaxableMinor: adjTotal('earning', true) + encashment,
    warnings,
  };
}
