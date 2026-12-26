import { checkMinimumWage } from './minimum-wage';

const rule = {
  rates: { unskilled: { monthlyMinor: '1000000', dailyMinor: '40000' } },
};
const check = (over: Partial<Parameters<typeof checkMinimumWage>[0]>) =>
  checkMinimumWage({
    category: 'unskilled',
    basis: 'monthly',
    wageMinor: 1000000n,
    rule,
    ...over,
  });

describe('checkMinimumWage', () => {
  it('passes a wage at the floor and flags one below it', () => {
    expect(check({})).toBeNull();
    expect(check({ wageMinor: 999999n })).toBe('BELOW_MINIMUM_WAGE');
  });

  it('compares a rate with the rate of the same basis', () => {
    expect(check({ basis: 'daily', wageMinor: 39999n })).toBe(
      'BELOW_MINIMUM_WAGE',
    );
    expect(check({ basis: 'hourly', wageMinor: 1n })).toBe(
      'MINIMUM_WAGE_NOT_SET',
    );
  });

  it('says when it could not check, and nothing without a category', () => {
    expect(check({ wageMinor: null })).toBe('MINIMUM_WAGE_NOT_CHECKED');
    expect(check({ rule: undefined })).toBe('MINIMUM_WAGE_NOT_SET');
    expect(check({ category: null, rule: undefined })).toBeNull();
  });
});
