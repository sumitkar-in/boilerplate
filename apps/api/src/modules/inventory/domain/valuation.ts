import {
  Rational,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';

/** Stock of one item in one warehouse: scaled quantity and its value in minor units. */
export type Level = { qty: bigint; value: bigint };

/** How a value is rounded: the document's currency and the tenant's rounding mode. */
export type Rounding = { currency: CurrencyCode; mode: RoundingMode };

/** The one rounding point of stock valuation. */
const toMinor = (value: Rational, r: Rounding) =>
  round({ value, currency: r.currency }, r.mode).minor;

/** quantity x unit cost, where unit cost is per one whole unit and quantity is scaled. */
export function lineValue(
  qty: bigint,
  unitCostMinor: bigint,
  scale: number,
  rounding: Rounding,
): bigint {
  return toMinor(
    new Rational(qty * unitCostMinor, 10n ** BigInt(scale)),
    rounding,
  );
}

/**
 * The value that leaves with `qty` at the weighted average. Taking everything takes the whole value, so no
 * residue stays behind. With nothing on hand there is no average, and the value is zero.
 */
export function outValue(
  level: Level,
  qty: bigint,
  rounding: Rounding,
): bigint {
  if (level.qty <= 0n) return 0n;
  if (qty === level.qty) return level.value;
  return toMinor(new Rational(level.value * qty, level.qty), rounding);
}
