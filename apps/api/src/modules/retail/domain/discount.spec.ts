import { couponDiscount, spreadDiscount, type CouponRule } from './discount';

const coupon: CouponRule = {
  code: 'SAVE10',
  kind: 'percent',
  valueBp: 1000,
  valueMinor: 0n,
  minBillMinor: 500n,
  validFrom: '2026-01-01',
  validTo: '2026-12-31',
  maxUses: 1,
  usedCount: 0,
  isActive: true,
};

describe('bill discounts', () => {
  it('takes a percentage, rounded down, and never more than the bill', () => {
    expect(couponDiscount(coupon, 999n, '2026-06-01')).toBe(99n);
    const flat = { ...coupon, kind: 'amount' as const, valueMinor: 9999n };
    expect(couponDiscount(flat, 600n, '2026-06-01')).toBe(600n);
  });

  it.each([
    [{}, 400n, '2026-06-01'],
    [{}, 999n, '2027-01-01'],
    [{}, 999n, '2025-12-31'],
    [{ usedCount: 1 }, 999n, '2026-06-01'],
    [{ isActive: false }, 999n, '2026-06-01'],
  ])('refuses %o on %s at %s', (patch, bill, date) => {
    expect(() => couponDiscount({ ...coupon, ...patch }, bill, date)).toThrow();
  });

  it('spreads over lines exactly, leaving free lines alone', () => {
    const shares = spreadDiscount([100n, 0n, 200n], 100n, 'INR');
    expect(shares[1]).toBe(0n);
    expect(shares.reduce((s, x) => s + x, 0n)).toBe(100n);
    expect(() => spreadDiscount([100n], 101n, 'INR')).toThrow();
  });
});
