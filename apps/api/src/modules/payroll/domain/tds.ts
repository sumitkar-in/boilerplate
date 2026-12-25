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
): bigint {
  const taxable =
    projectedTaxableMinor - BigInt(regime.standardDeductionMinor) > 0n
      ? projectedTaxableMinor - BigInt(regime.standardDeductionMinor)
      : 0n;
  let tax = slabTax(taxable, regime, cur, mode);
  if (taxable <= BigInt(regime.rebateLimitMinor)) {
    const rebate = BigInt(regime.rebateMaxMinor);
    tax = tax > rebate ? tax - rebate : 0n;
  } else {
    // Marginal relief on the rebate: tax cannot exceed the income above the rebate limit.
    const over = taxable - BigInt(regime.rebateLimitMinor);
    if (
      tax > over &&
      slabTax(BigInt(regime.rebateLimitMinor), regime, cur, mode) <=
        BigInt(regime.rebateMaxMinor)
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
    const taxAtThreshold = slabTax(threshold, regime, cur, mode);
    const cap = taxAtThreshold + (taxable - threshold);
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
  const projected =
    input.ytdTaxableMinor +
    (input.oneOffTaxableMinor ?? 0n) +
    input.currentTaxableMinor * BigInt(input.monthsRemaining);
  const owed = annualTax(projected, regime, cur, mode) - input.ytdWithheldMinor;
  if (owed <= 0n) return 0n;
  return round(
    { value: new Rational(owed, BigInt(input.monthsRemaining)), currency: cur },
    mode,
  ).minor;
}
