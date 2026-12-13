import {
  assertDisjoint,
  creditFor,
  ledgerFor,
  ledgerMapKey,
  TaxPolicyError,
} from './tax-policy';

describe('tax policy lookups', () => {
  it('returns the rule for a rate class and refuses a missing one', () => {
    const rules = new Map([['standard', 'recoverable' as const]]);
    expect(creditFor(rules, 'standard')).toBe('recoverable');
    expect(() => creditFor(rules, 'special')).toThrow(TaxPolicyError);
  });

  it('finds the mapped ledger per direction, component and treatment', () => {
    const map = new Map([
      [ledgerMapKey('input', 'part-a', 'blocked'), 'led-1'],
    ]);
    expect(ledgerFor(map, 'input', 'part-a', 'blocked')).toBe('led-1');
    expect(() => ledgerFor(map, 'input', 'part-a', 'recoverable')).toThrow(
      /map it in the tax settings/,
    );
  });

  it('refuses a tax ledger that is also an item ledger', () => {
    expect(() => assertDisjoint(['a'], ['b', 'a'])).toThrow(TaxPolicyError);
    expect(() => assertDisjoint(['a'], ['b'])).not.toThrow();
  });
});
