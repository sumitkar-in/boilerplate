import { variance } from './budget';

describe('variance', () => {
  it('flags spending past the alert level only', () => {
    expect(variance(1000n, 900n, 80, true)).toEqual({
      varianceMinor: 100n,
      utilisationBp: 9000,
      overspent: true,
    });
    expect(variance(1000n, 900n, 100, true).overspent).toBe(false);
    expect(variance(1000n, 2000n, 100, false).overspent).toBe(false);
    expect(variance(0n, 5n, 100, true)).toMatchObject({
      utilisationBp: null,
      overspent: true,
    });
  });
});
