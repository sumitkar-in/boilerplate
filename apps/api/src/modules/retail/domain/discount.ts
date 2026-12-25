import { allocate, money, type CurrencyCode } from '../../../core/money';
import { RetailRuleError } from './retail';

export interface CouponRule {
  code: string;
  kind: 'percent' | 'amount';
  valueBp: number;
  valueMinor: bigint;
  minBillMinor: bigint;
  validFrom: string | null;
  validTo: string | null;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
}

/** What a coupon takes off a bill of this value on this date. A percentage rounds down, in the shop's favour. */
export function couponDiscount(
  coupon: CouponRule,
  billMinor: bigint,
  date: string,
): bigint {
  const refuse = (why: string) => {
    throw new RetailRuleError(`Coupon ${coupon.code} ${why}`);
  };
  if (!coupon.isActive) refuse('is not active');
  if (coupon.validFrom && date < coupon.validFrom) refuse('is not valid yet');
  if (coupon.validTo && date > coupon.validTo) refuse('has expired');
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses)
    refuse('has been used up');
  if (billMinor < coupon.minBillMinor) refuse('needs a larger bill');
  const off =
    coupon.kind === 'percent'
      ? (billMinor * BigInt(coupon.valueBp)) / 10000n
      : coupon.valueMinor;
  return off > billMinor ? billMinor : off;
}

/** Splits money off the whole bill over its lines in proportion to their value; the shares add up exactly. */
export function spreadDiscount(
  lines: readonly bigint[],
  off: bigint,
  currency: CurrencyCode,
): bigint[] {
  const total = lines.reduce((s, x) => s + x, 0n);
  if (off < 0n) throw new RetailRuleError('A discount cannot be negative');
  if (off > total)
    throw new RetailRuleError('A discount cannot be more than the bill');
  if (off === 0n) return lines.map(() => 0n);
  return allocate(money(off, currency), [...lines]).map((m) => m.minor);
}
