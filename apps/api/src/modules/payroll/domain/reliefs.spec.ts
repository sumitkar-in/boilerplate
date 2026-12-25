import type { CurrencyCode } from '../../../core/money';
import { RULE_PRESETS, type TaxReliefRule } from '../rules/presets';
import { deductions, rentRelief } from './reliefs';

const rule = RULE_PRESETS.filter((r) => r.key === 'tax_reliefs').at(-1)!
  .value as TaxReliefRule;
const month = {
  allowanceMinor: 2_000_000n,
  wageMinor: 4_000_000n,
  rentMinor: 2_500_000n,
  city: 'Pune',
};

describe('tax reliefs', () => {
  it('exempts the least of the allowance, rent over a tenth of wage, and the city share', () => {
    const of = (m: Partial<typeof month>) =>
      rentRelief(
        [{ ...month, ...m }],
        rule.hra,
        'INR' as CurrencyCode,
        'HALF_UP',
      );
    expect(of({})).toBe(2_000_000n);
    expect(of({ city: 'Nagpur' })).toBe(1_600_000n);
    expect(of({ city: ' bangalore ' })).toBe(2_000_000n);
    expect(of({ rentMinor: 1_000_000n })).toBe(600_000n);
    expect(of({ rentMinor: 300_000n })).toBe(0n);
  });

  it('holds savings, own provident fund included, to the shared limit', () => {
    const claims = new Map([
      ['SAVINGS', 12_000_000n],
      ['HEALTH_SELF', 9_000_000n],
    ]);
    expect(deductions(rule, claims, 6_000_000n).totalMinor).toBe(17_500_000n);
  });

  it('caps both health lines for parents together', () => {
    const claims = new Map([
      ['HEALTH_PARENTS', 2_500_000n],
      ['HEALTH_PARENTS_SENIOR', 5_000_000n],
    ]);
    expect(deductions(rule, claims, 0n).totalMinor).toBe(5_000_000n);
  });
});
