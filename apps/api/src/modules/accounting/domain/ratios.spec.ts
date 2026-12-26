import { financialRatios, ratio } from './ratios';

describe('financial ratios', () => {
  it('rounds to two decimals and keeps the sign', () => {
    expect(ratio(1n, 3n)).toBe('0.33');
    expect(ratio(2n, 3n)).toBe('0.67');
    expect(ratio(-1n, 8n)).toBe('-0.13');
    expect(ratio(1n, 0n)).toBeNull();
    expect(ratio(null, 5n)).toBeNull();
  });

  it('leaves out what the chart cannot say', () => {
    expect(
      financialRatios({
        currentAssets: 300n,
        currentLiabilities: 200n,
        inventory: 100n,
        liabilities: 200n,
        equity: 400n,
        income: 0n,
        profit: 0n,
      }),
    ).toEqual({
      current: '1.50',
      quick: '1.00',
      netMarginPercent: null,
      debtToEquity: '0.50',
    });
  });
});
