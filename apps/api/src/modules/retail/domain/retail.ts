import type { RetailPurchaseStatus } from '@boilerplate/contracts';
import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';

/** A broken retail rule; the services map it to 400. */
export class RetailRuleError extends Error {}

/** Quantities carry at most this many decimals (the inventory limit, MAX_QTY_SCALE). */
const QTY_DECIMALS = 4;
const QTY_UNIT = 10n ** BigInt(QTY_DECIMALS);

/** A quantity as an exact scaled integer: "2.5" is 25000. Refuses zero, negatives and too many decimals. */
export function scaleQty(text: string): bigint {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m) throw new RetailRuleError(`"${text}" is not a quantity`);
  const frac = m[2] ?? '';
  if (frac.length > QTY_DECIMALS)
    throw new RetailRuleError(
      `A quantity has at most ${QTY_DECIMALS} decimals`,
    );
  const scaled =
    BigInt(m[1]) * QTY_UNIT + BigInt(frac.padEnd(QTY_DECIMALS, '0'));
  if (scaled <= 0n) throw new RetailRuleError('A quantity must be above nil');
  return scaled;
}

/** A quantity on hand as read from stock: zero is allowed, and a negative balance counts as nothing on hand. */
export function onHandQty(text: string): bigint {
  if (text.trim().startsWith('-')) return 0n;
  const [whole, frac = ''] = text.trim().split('.');
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(frac))
    throw new RetailRuleError(`"${text}" is not a quantity`);
  return (
    BigInt(whole) * QTY_UNIT +
    BigInt(frac.padEnd(QTY_DECIMALS, '0').slice(0, QTY_DECIMALS))
  );
}

/** The inverse of `scaleQty`, without trailing zeros: 25000 is "2.5". */
export function showQty(scaled: bigint): string {
  const whole = scaled / QTY_UNIT;
  const frac = (scaled % QTY_UNIT)
    .toString()
    .padStart(QTY_DECIMALS, '0')
    .replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole.toString();
}

/** Quantity times the price of one unit, rounded once to a minor unit. */
export function lineAmount(
  qty: string,
  unitMinor: bigint,
  currency: CurrencyCode,
  mode: RoundingMode,
): bigint {
  if (unitMinor < 0n) throw new RetailRuleError('A price cannot be negative');
  const q = new Rational(scaleQty(qty), QTY_UNIT);
  return round(mul(money(unitMinor, currency), q), mode).minor;
}

export interface TaxedTotals {
  /** Per line, what is credited to sales (net of tax). */
  itemMinor: bigint[];
  /** Tax per ledger line, as the tax plan returns it. */
  taxMinor: bigint[];
}

/** Total of a bill: the net amounts plus the tax lines. */
export const billTotal = (t: TaxedTotals): bigint =>
  t.itemMinor.reduce((s, x) => s + x, 0n) +
  t.taxMinor.reduce((s, x) => s + x, 0n);

/** At the counter the bill is paid in full unless a customer is attached for credit/unpaid billing. */
export function assertPaid(
  totalMinor: bigint,
  paymentsMinor: bigint[],
  allowUnpaid = false,
): void {
  if (paymentsMinor.some((p) => p <= 0n))
    throw new RetailRuleError('A payment must be above nil');
  const paid = paymentsMinor.reduce((s, x) => s + x, 0n);
  if (!allowUnpaid && paid !== totalMinor)
    throw new RetailRuleError(
      `The payments (${paid}) must equal the bill total (${totalMinor})`,
    );
  if (paid > totalMinor)
    throw new RetailRuleError(
      `The payments (${paid}) cannot exceed the bill total (${totalMinor})`,
    );
}

/** What is still to arrive on a purchase line, as scaled quantities; never negative. */
export const remainingQty = (ordered: string, received: string): bigint => {
  const left = scaleQty(ordered) - (received === '0' ? 0n : scaleQty(received));
  return left > 0n ? left : 0n;
};

/** Adds a receipt to what has arrived; refuses to receive more than was ordered. */
export function receive(
  ordered: string,
  received: string,
  now: string,
): string {
  const have = received === '0' ? 0n : scaleQty(received);
  const total = have + scaleQty(now);
  if (total > scaleQty(ordered))
    throw new RetailRuleError(
      `Only ${showQty(scaleQty(ordered) - have)} is still to arrive`,
    );
  return showQty(total);
}

export function purchaseStatus(
  lines: ReadonlyArray<{ ordered: string; received: string }>,
): RetailPurchaseStatus {
  const got = lines.map((l) =>
    l.received === '0' ? 0n : scaleQty(l.received),
  );
  if (got.every((g) => g === 0n)) return 'open';
  return lines.every((l, i) => got[i] >= scaleQty(l.ordered))
    ? 'received'
    : 'partly_received';
}

/** What a bill line issues from stock and what it sells without stock behind it, as scaled quantities. */
export function splitByStock(
  requested: string,
  available: bigint,
): { issue: bigint; short: bigint } {
  const want = scaleQty(requested);
  const have = available > 0n ? available : 0n;
  const issue = want < have ? want : have;
  return { issue, short: want - issue };
}

/** A line's amount after its discount; the discount is money off the whole line, never more than the line. */
export function discounted(gross: bigint, discount: bigint): bigint {
  if (discount < 0n) throw new RetailRuleError('A discount cannot be negative');
  if (discount > gross)
    throw new RetailRuleError('A discount cannot be more than the line');
  return gross - discount;
}
