import { discountBp, onBillBasis } from './discount-limit';

describe('discount limit', () => {
  it('counts a lowered price, a line discount and a bill discount', () => {
    expect(discountBp([{ list: 1000n, net: 900n }], 0n)).toBe(1000);
    expect(discountBp([{ list: 1000n, net: 900n }], 100n)).toBe(2000);
  });

  it('gives no room for a line sold above its price', () => {
    expect(
      discountBp(
        [
          { list: 1000n, net: 2000n },
          { list: 1000n, net: 500n },
        ],
        0n,
      ),
    ).toBe(2500);
  });

  it('rounds up and handles nothing to measure', () => {
    expect(discountBp([{ list: 3000n, net: 2999n }], 0n)).toBe(4);
    expect(discountBp([], 0n)).toBe(0);
  });

  it('puts a quoted price on the basis of the bill', () => {
    expect(onBillBasis(118n, true, false, 1800)).toBe(100n);
    expect(onBillBasis(100n, false, true, 1800)).toBe(118n);
    expect(onBillBasis(100n, false, false, 1800)).toBe(100n);
  });
});
