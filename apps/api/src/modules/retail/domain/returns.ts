import { RetailRuleError, scaleQty, showQty } from './retail';

/** A scaled quantity that may be nil (what has been returned or issued so far). */
export const scaledOrNil = (text: string): bigint =>
  text === '0' ? 0n : scaleQty(text);

const roundedShare = (total: bigint, part: bigint, of: bigint) =>
  (total * part * 2n + of) / (of * 2n);

/**
 * The part of a line's amount that goes back with `now` of its quantity. Shares are taken cumulatively, so
 * any sequence of partial returns adds up to exactly the original amount.
 */
export const shareOf = (
  total: bigint,
  before: bigint,
  now: bigint,
  of: bigint,
): bigint =>
  roundedShare(total, before + now, of) - roundedShare(total, before, of);

/** The quantity being returned, refused when it is more than what is left to return. */
export function returnable(
  sold: string,
  returned: bigint,
  now: string,
): bigint {
  const qty = scaleQty(now);
  const left = scaledOrNil(sold) - returned;
  if (qty > left)
    throw new RetailRuleError(
      `Only ${showQty(left > 0n ? left : 0n)} can still be returned`,
    );
  return qty;
}

const least = (a: bigint, b: bigint) => (a < b ? a : b);

/** Of the quantity returned now, the part that had left stock and so goes back into it. */
export const restock = (issued: bigint, before: bigint, now: bigint): bigint =>
  least(before + now, issued) - least(before, issued);

/**
 * Money handed back cannot exceed what was taken at the counter less earlier refunds; anything not handed
 * back comes off the customer's account, which needs a customer on the bill.
 */
export function creditedToAccount(a: {
  total: bigint;
  refunds: readonly bigint[];
  paid: bigint;
  refundedBefore: bigint;
  hasCustomer: boolean;
}): bigint {
  if (a.refunds.some((r) => r <= 0n))
    throw new RetailRuleError('A refund must be above nil');
  const now = a.refunds.reduce((s, x) => s + x, 0n);
  if (now > a.total)
    throw new RetailRuleError('The refund is more than the return');
  if (now > a.paid - a.refundedBefore)
    throw new RetailRuleError('The refund is more than was paid on the bill');
  if (now < a.total && !a.hasCustomer)
    throw new RetailRuleError('Refund the whole amount of a walk-in bill');
  return a.total - now;
}
