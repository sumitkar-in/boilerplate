import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';
import type { TdsRegime } from '../rules/presets';

const BP = 10_000n;

/** Tax on a taxable income from slabs (each slab's rate on the part of income inside it), rounded once. */
export function slabTax(
  taxableMinor: bigint,
  regime: TdsRegime,
  cur: CurrencyCode,
  mode: RoundingMode,
): bigint {
  let sum = new Rational(0n);
  for (const s of regime.slabs) {
    const lo = BigInt(s.fromMinor);
    if (taxableMinor <= lo) break;
    const hi = s.toMinor === null ? taxableMinor : BigInt(s.toMinor);
    const inside = (taxableMinor < hi ? taxableMinor : hi) - lo;
    sum = sum.add(new Rational(inside * BigInt(s.rateBp ?? 0), BP));
  }
  return round({ value: sum, currency: cur }, mode).minor;
}

/**
 * Yearly tax on a projected taxable income: slab tax, rebate for incomes up to the rebate limit, surcharge with
 * marginal relief (the surcharge never takes the tax above what the income over the threshold could pay), then cess.
 */
export function annualTax(
  projectedTaxableMinor: bigint,
  regime: TdsRegime,
  cur: CurrencyCode,
  mode: RoundingMode,
  /** Age reached in the tax year, where the regime gives a higher exemption by age. */
  age = 0,
): bigint {
  const exempt = BigInt(
    [...(regime.ageExemptions ?? [])]
      .sort((a, b) => b.fromAge - a.fromAge)
      .find((e) => age >= e.fromAge)?.exemptMinor ?? '0',
  );
  const onSlabs = (income: bigint) => {
    const all = slabTax(income, regime, cur, mode);
    const free = slabTax(income < exempt ? income : exempt, regime, cur, mode);
    return all - free;
  };
  const taxable =
    projectedTaxableMinor - BigInt(regime.standardDeductionMinor) > 0n
      ? projectedTaxableMinor - BigInt(regime.standardDeductionMinor)
      : 0n;
  let tax = onSlabs(taxable);
  if (taxable <= BigInt(regime.rebateLimitMinor)) {
    const rebate = BigInt(regime.rebateMaxMinor);
    tax = tax > rebate ? tax - rebate : 0n;
  } else if (regime.marginalRelief ?? true) {
    // Marginal relief on the rebate: tax cannot exceed the income above the rebate limit.
    const over = taxable - BigInt(regime.rebateLimitMinor);
    if (
      tax > over &&
      onSlabs(BigInt(regime.rebateLimitMinor)) <= BigInt(regime.rebateMaxMinor)
    )
      tax = over;
  }
  const band = [...regime.surcharge]
    .reverse()
    .find((b) => taxable > BigInt(b.aboveMinor));
  if (band) {
    const rate = new Rational(BigInt(band.rateBp), BP);
    let withSurcharge = tax + round(mul(money(tax, cur), rate), mode).minor;
    const threshold = BigInt(band.aboveMinor);
    // What someone at the threshold pays, surcharge of the band below included, plus the income above it.
    const below = regime.surcharge
      .filter((b) => BigInt(b.aboveMinor) < threshold)
      .reduce((max, b) => (b.rateBp > max ? b.rateBp : max), 0);
    const atThreshold = onSlabs(threshold);
    const cap =
      atThreshold +
      round(mul(money(atThreshold, cur), new Rational(BigInt(below), BP)), mode)
        .minor +
      (taxable - threshold);
    if (withSurcharge > cap) withSurcharge = cap > tax ? cap : tax;
    tax = withSurcharge;
  }
  return (
    tax +
    round(mul(money(tax, cur), new Rational(BigInt(regime.cessBp), BP)), mode)
      .minor
  );
}

export interface TdsInput {
  /** Taxable pay already paid this financial year, before this month. */
  ytdTaxableMinor: bigint;
  /** This month's taxable pay. */
  currentTaxableMinor: bigint;
  /** Part of this month that will not repeat, on top of `currentTaxableMinor`. */
  oneOffTaxableMinor?: bigint;
  /** Months left in the year, counting this one. */
  monthsRemaining: number;
  /** Tax already withheld this financial year. */
  ytdWithheldMinor: bigint;
  /** Deductions for the whole year, taken off the projected income. */
  reliefsMinor?: bigint;
  /** Age reached in the tax year. */
  age?: number;
}

/**
 * Withholding for the month: project the year (paid so far + this month + this month's pay for each month left),
 * take the yearly tax, subtract what was already withheld and spread the rest over the months left. Never negative.
 */
export function monthlyWithholding(
  input: TdsInput,
  regime: TdsRegime,
  cur: CurrencyCode,
  mode: RoundingMode,
): bigint {
  if (input.monthsRemaining < 1) return 0n;
  const gross =
    input.ytdTaxableMinor +
    (input.oneOffTaxableMinor ?? 0n) +
    input.currentTaxableMinor * BigInt(input.monthsRemaining);
  const reliefs = input.reliefsMinor ?? 0n;
  const projected = gross > reliefs ? gross - reliefs : 0n;
  const owed =
    annualTax(projected, regime, cur, mode, input.age) - input.ytdWithheldMinor;
  if (owed <= 0n) return 0n;
  return round(
    { value: new Rational(owed, BigInt(input.monthsRemaining)), currency: cur },
    mode,
  ).minor;
}
