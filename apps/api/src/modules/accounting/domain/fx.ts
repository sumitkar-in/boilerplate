import {
  convert,
  currency,
  money,
  prorate,
  Rational,
  type RoundingMode,
} from '../../../core/money';

export class FxRuleError extends Error {}

/** A rate is base units for one foreign unit, as typed: a positive decimal. */
export const RATE_PATTERN = /^(?!0+(\.0+)?$)\d{1,9}(\.\d{1,8})?$/;

export function toBase(
  minor: bigint,
  from: string,
  to: string,
  rate: string,
  mode: RoundingMode,
): bigint {
  const fx = {
    from: currency(from),
    to: currency(to),
    rate: Rational.fromDecimal(rate),
  };
  return convert(money(minor, fx.from), fx, mode).minor;
}

/**
 * The part of a bill's base value that a payment of `paid` foreign units clears. The payment that clears the
 * foreign balance takes whatever base balance is left, so both reach nothing together.
 */
export function carriedValue(
  a: {
    paid: bigint;
    foreignLeft: bigint;
    foreignTotal: bigint;
    baseTotal: bigint;
    baseLeft: bigint;
  },
  base: string,
  mode: RoundingMode,
): bigint {
  if (a.paid <= 0n || a.paid > a.foreignLeft)
    throw new FxRuleError(
      'Pay more than nothing and no more than is outstanding',
    );
  if (a.paid === a.foreignLeft) return a.baseLeft;
  const share = prorate(
    money(a.baseTotal, currency(base)),
    a.paid,
    a.foreignTotal,
    mode,
  ).minor;
  return share < a.baseLeft ? share : a.baseLeft;
}

export interface OpenForeignBill {
  direction: 'receivable' | 'payable';
  currency: string;
  /** Still owed, in the bill's currency and at its value in the books. */
  foreignMinor: bigint;
  carriedMinor: bigint;
}

/**
 * Open bills at a closing rate, one row for each currency and side. `gainMinor` is what the books gain by it: more
 * owed to us, or less owed by us. Each bill is converted and rounded once.
 */
export function revalue(
  bills: readonly OpenForeignBill[],
  rates: ReadonlyMap<string, string>,
  base: string,
  mode: RoundingMode,
) {
  const rows = new Map<string, OpenForeignBill & { valueMinor: bigint }>();
  for (const b of bills) {
    const rate = rates.get(b.currency);
    if (!rate) throw new FxRuleError(`Give the closing rate of ${b.currency}`);
    const value = toBase(b.foreignMinor, b.currency, base, rate, mode);
    const id = `${b.currency}|${b.direction}`;
    const row = rows.get(id);
    if (row) {
      row.foreignMinor += b.foreignMinor;
      row.carriedMinor += b.carriedMinor;
      row.valueMinor += value;
    } else rows.set(id, { ...b, valueMinor: value });
  }
  return [...rows.values()].map((r) => ({
    ...r,
    gainMinor:
      r.direction === 'receivable'
        ? r.valueMinor - r.carriedMinor
        : r.carriedMinor - r.valueMinor,
  }));
}
