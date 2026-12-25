import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';
import type {
  BonusRule,
  EpsRule,
  EsiRule,
  GratuityRule,
  LwfRule,
  PfRule,
  Slab,
} from '../rules/presets';

const BP = 10_000n;
const MONTHS_PER_YEAR = 12n;

export interface Statutory {
  amountMinor: bigint;
  /** Set when a ceiling changed the result, so the run can tell the user. */
  warning?: string;
}

const pct = (
  base: bigint,
  bp: number,
  cur: CurrencyCode,
  mode: RoundingMode,
): bigint =>
  round(mul(money(base, cur), new Rational(BigInt(bp), BP)), mode).minor;

/** Provident fund: a rate of the contribution wage, capped at the ceiling unless the tenant pays on actual. */
/** The part of a month before a ceiling changed: the old ceiling, and how many of the days paid fell in it. */
export interface EarlierCeiling {
  ceilingMinor: string;
  days: number;
  of: number;
}

/**
 * The wage up to the ceiling. When the ceiling changed inside the month, each part is capped on its own, on its
 * share of the days.
 */
export function cappedWage(
  wageMinor: bigint,
  ceilingMinor: string,
  cur: CurrencyCode,
  mode: RoundingMode,
  earlier?: EarlierCeiling,
): bigint {
  const under = (ceiling: string) =>
    wageMinor > BigInt(ceiling) ? BigInt(ceiling) : wageMinor;
  if (!earlier?.days || !earlier.of) return under(ceilingMinor);
  const weighted =
    under(earlier.ceilingMinor) * BigInt(earlier.days) +
    under(ceilingMinor) * BigInt(earlier.of - earlier.days);
  return round(
    mul(money(weighted, cur), new Rational(1n, BigInt(earlier.of))),
    mode,
  ).minor;
}

export function pf(
  wageMinor: bigint,
  rule: PfRule,
  who: 'employee' | 'employer',
  cur: CurrencyCode,
  mode: RoundingMode,
  earlier?: EarlierCeiling,
): Statutory {
  const base = rule.contributeOnActual
    ? wageMinor
    : cappedWage(wageMinor, rule.wageCeilingMinor, cur, mode, earlier);
  const capped = base < wageMinor;
  return {
    amountMinor: pct(
      base,
      who === 'employee' ? rule.employeeBp : rule.employerBp,
      cur,
      mode,
    ),
    warning: capped ? 'PF_WAGE_CEILING' : undefined,
  };
}

/** The pension share, insurance and administration charges on one person's provident fund wage. */
export function pfCharge(
  wageMinor: bigint,
  pfRule: PfRule,
  rule: EpsRule,
  charge: 'pension' | 'edli' | 'admin',
  cur: CurrencyCode,
  mode: RoundingMode,
  earlier?: {
    pf?: EarlierCeiling;
    pension?: EarlierCeiling;
    edli?: EarlierCeiling;
  },
): Statutory {
  const upTo = (ceiling: string, before?: EarlierCeiling) =>
    cappedWage(wageMinor, ceiling, cur, mode, before);
  if (charge === 'pension')
    return {
      amountMinor: pct(
        upTo(rule.pensionCeilingMinor, earlier?.pension),
        rule.pensionBp,
        cur,
        mode,
      ),
    };
  if (charge === 'edli')
    return {
      amountMinor: pct(
        upTo(rule.edliCeilingMinor, earlier?.edli),
        rule.edliBp,
        cur,
        mode,
      ),
    };
  // Administration is charged on the wage contributions are worked on. The establishment minimum is not applied.
  const base = pfRule.contributeOnActual
    ? wageMinor
    : upTo(pfRule.wageCeilingMinor, earlier?.pf);
  return { amountMinor: pct(base, rule.adminBp, cur, mode) };
}

/** Employee state insurance: only while gross is at or below the eligibility ceiling. */
export function esi(
  grossMinor: bigint,
  rule: EsiRule,
  who: 'employee' | 'employer',
  cur: CurrencyCode,
  mode: RoundingMode,
  /** Pay that decides coverage, when it differs from the pay contributions are worked on. */
  eligibilityMinor: bigint = grossMinor,
  /** Already covered in this contribution period, so the ceiling no longer takes them out. */
  covered = false,
): Statutory {
  if (!covered && eligibilityMinor > BigInt(rule.grossCeilingMinor))
    return { amountMinor: 0n, warning: 'ESI_NOT_ELIGIBLE' };
  // ESI rounds up to the next whole unit in practice; the mode is the tenant's choice.
  return {
    amountMinor: pct(
      grossMinor,
      who === 'employee' ? rule.employeeBp : rule.employerBp,
      cur,
      mode,
    ),
  };
}

/** Professional tax: the flat amount of the slab the monthly gross falls in. */
export function professionalTax(grossMinor: bigint, slabs: Slab[]): bigint {
  const slab = slabs.find(
    (s) =>
      grossMinor >= BigInt(s.fromMinor) &&
      (s.toMinor === null || grossMinor < BigInt(s.toMinor)),
  );
  return slab ? BigInt(slab.amountMinor ?? '0') : 0n;
}

/** Labour welfare fund: collected only in the rule's months. */
export function lwf(
  month: number,
  rule: LwfRule,
  who: 'employee' | 'employer',
): bigint {
  if (!rule.months.includes(month)) return 0n;
  return BigInt(who === 'employee' ? rule.employeeMinor : rule.employerMinor);
}

/** Statutory bonus accrued for one month: the rate on the wage, the wage capped at the calculation ceiling. */
export function bonusAccrual(
  wageMinor: bigint,
  grossMinor: bigint,
  rule: BonusRule,
  cur: CurrencyCode,
  mode: RoundingMode,
): Statutory {
  if (grossMinor > BigInt(rule.eligibilityCeilingMinor))
    return { amountMinor: 0n, warning: 'BONUS_NOT_ELIGIBLE' };
  const cap = BigInt(rule.calcCeilingMinor);
  const base = wageMinor > cap ? cap : wageMinor;
  return { amountMinor: pct(base, rule.rateBp, cur, mode) };
}

/** Gratuity due on exit: last wage x numerator / denominator x completed years, capped; nothing before the minimum service. */
export function gratuityDue(
  lastWageMinor: bigint,
  completedYears: number,
  rule: GratuityRule,
  cur: CurrencyCode,
  mode: RoundingMode,
): bigint {
  if (completedYears < rule.minYears) return 0n;
  const amount = round(
    mul(
      money(lastWageMinor, cur),
      new Rational(
        BigInt(rule.numerator) * BigInt(completedYears),
        BigInt(rule.denominator),
      ),
    ),
    mode,
  ).minor;
  const cap = BigInt(rule.capMinor);
  return amount > cap ? cap : amount;
}

/** Monthly provision for gratuity: one year's worth spread over twelve months. */
export function gratuityAccrual(
  wageMinor: bigint,
  rule: GratuityRule,
  cur: CurrencyCode,
  mode: RoundingMode,
): bigint {
  return round(
    mul(
      money(wageMinor, cur),
      new Rational(
        BigInt(rule.numerator),
        BigInt(rule.denominator) * MONTHS_PER_YEAR,
      ),
    ),
    mode,
  ).minor;
}

/** The first month, `YYYY-MM`, of the contribution period a month falls in. */
export function contributionPeriodStart(month: string, startMonths: number[]) {
  const [year, m] = month.split('-').map(Number);
  const sorted = [...startMonths].sort((a, b) => a - b);
  const earlier = sorted.filter((s) => s <= m).at(-1);
  const [y, start] = earlier ? [year, earlier] : [year - 1, sorted.at(-1)!];
  return `${y}-${String(start).padStart(2, '0')}`;
}

/** An amount to the nearest whole unit, halves up. */
export function toUnit(amountMinor: bigint, unitMinor: bigint): bigint {
  const rest = amountMinor % unitMinor;
  return amountMinor - rest + (rest * 2n >= unitMinor ? unitMinor : 0n);
}
