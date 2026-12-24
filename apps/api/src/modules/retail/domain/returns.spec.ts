import { discounted, RetailRuleError } from './retail';
import { creditedToAccount, restock, returnable, shareOf } from './returns';

describe('line discount', () => {
  it('comes off the line and never exceeds it', () => {
    expect(discounted(1000n, 150n)).toBe(850n);
    expect(discounted(1000n, 1000n)).toBe(0n);
    expect(() => discounted(1000n, 1001n)).toThrow(RetailRuleError);
    expect(() => discounted(1000n, -1n)).toThrow(RetailRuleError);
  });
});

describe('returns', () => {
  it('partial shares add up to exactly the original', () => {
    const [a, b, c] = [0n, 1n, 2n].map((before) =>
      shareOf(100n, before, 1n, 3n),
    );
    expect(a + b + c).toBe(100n);
  });
  it('returns no more than is left', () => {
    expect(returnable('3', 10_000n, '2')).toBe(20_000n);
    expect(() => returnable('3', 10_000n, '2.5')).toThrow(RetailRuleError);
  });
  it('restocks only what had left stock', () => {
    expect(restock(20_000n, 0n, 30_000n)).toBe(20_000n);
    expect(restock(20_000n, 10_000n, 20_000n)).toBe(10_000n);
    expect(restock(0n, 0n, 10_000n)).toBe(0n);
  });
  it('caps cash back and needs a customer for the rest', () => {
    const base = { total: 500n, paid: 500n, refundedBefore: 0n };
    expect(
      creditedToAccount({ ...base, refunds: [500n], hasCustomer: false }),
    ).toBe(0n);
    expect(creditedToAccount({ ...base, refunds: [], hasCustomer: true })).toBe(
      500n,
    );
    for (const bad of [
      { refunds: [400n], hasCustomer: false },
      { refunds: [600n], hasCustomer: true },
      { refunds: [500n], hasCustomer: true, refundedBefore: 100n },
    ])
      expect(() => creditedToAccount({ ...base, ...bad })).toThrow(
        RetailRuleError,
      );
  });
});
