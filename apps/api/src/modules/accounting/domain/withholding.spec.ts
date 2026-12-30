import { liableBase, rateFor, withheld, yearStart } from './withholding';

const contractor = {
  rateBp: 100,
  singleThresholdMinor: 3_000_000n,
  annualThresholdMinor: 10_000_000n,
  excessOnly: false,
};

describe('withholding', () => {
  it('lets small bills through until the year crosses the limit', () => {
    expect(liableBase(contractor, 2_000_000n, 0n, 0n)).toBe(0n);
    expect(liableBase(contractor, 4_000_000n, 0n, 0n)).toBe(4_000_000n);
    // Crossing the yearly limit catches up what went through untaxed.
    expect(liableBase(contractor, 2_000_000n, 9_000_000n, 4_000_000n)).toBe(
      7_000_000n,
    );
  });
  it('taxes only the excess when the rule says so', () => {
    const goods = {
      ...contractor,
      singleThresholdMinor: null,
      excessOnly: true,
    };
    expect(liableBase(goods, 2_000_000n, 9_000_000n, 0n)).toBe(1_000_000n);
  });
  it('charges the higher rate without a PAN', () => {
    expect(rateFor({ rateBp: 100, noPanRateBp: 2000 }, true)).toBe(100);
    expect(rateFor({ rateBp: 100, noPanRateBp: 2000 }, false)).toBe(2000);
    expect(rateFor({ rateBp: 100, noPanRateBp: null }, false)).toBe(100);
  });
  it('rounds the whole tax once, to the rupee', () => {
    const parts = [
      { base: 1_012_300n, rateBp: 100 },
      { base: 1_012_300n, rateBp: 50 },
    ];
    // 101.23 + 50.615 = 151.845, so 152 rupees.
    expect(withheld(parts, 'INR', 100n)).toBe(15_200n);
    expect(withheld(parts, 'INR')).toBe(15_185n);
  });
  it('rounds the tax and finds the financial year', () => {
    expect(withheld([{ base: 150n, rateBp: 100 }], 'INR')).toBe(2n);
    expect(yearStart('2027-03-31', 4)).toBe('2026-04-01');
    expect(yearStart('2026-04-01', 4)).toBe('2026-04-01');
  });
});
