import {
  NumberingRuleError,
  assertPrefixTemplate,
  fiscalYearStart,
  periodKey,
  renderPrefix,
} from './numbering-period';

describe('periodKey', () => {
  it('never resets', () => {
    expect(periodKey('2026-12-31', 'never', 4)).toBe('');
  });

  it('calendar year and month', () => {
    expect(periodKey('2026-03-15', 'calendar-year', 4)).toBe('2026');
    expect(periodKey('2026-03-05', 'monthly', 4)).toBe('2026-03');
  });

  it('fiscal year starting in April rolls over on 1 April', () => {
    expect(periodKey('2026-03-31', 'fiscal-year', 4)).toBe('2025-26');
    expect(periodKey('2026-04-01', 'fiscal-year', 4)).toBe('2026-27');
    expect(periodKey('2026-12-31', 'fiscal-year', 4)).toBe('2026-27');
  });

  it('handles the century boundary and a January start', () => {
    expect(periodKey('2099-06-01', 'fiscal-year', 4)).toBe('2099-00');
    expect(periodKey('2026-06-01', 'fiscal-year', 1)).toBe('2026');
    expect(fiscalYearStart('2026-01-01', 4)).toBe(2025);
  });

  it('rejects impossible dates and bad months', () => {
    expect(() => periodKey('2026-02-30', 'calendar-year', 4)).toThrow(
      NumberingRuleError,
    );
    expect(() => periodKey('26-02-01', 'calendar-year', 4)).toThrow(
      NumberingRuleError,
    );
    expect(() => periodKey('2026-02-01', 'fiscal-year', 13)).toThrow(
      NumberingRuleError,
    );
  });

  it('accepts 29 February only in leap years', () => {
    expect(periodKey('2028-02-29', 'monthly', 4)).toBe('2028-02');
    expect(() => periodKey('2027-02-29', 'monthly', 4)).toThrow(
      NumberingRuleError,
    );
  });
});

describe('prefix templates', () => {
  it('renders the period token', () => {
    expect(renderPrefix('INV/{PERIOD}/', '2026-27')).toBe('INV/2026-27/');
    expect(renderPrefix('JV-', '')).toBe('JV-');
  });

  it('accepts valid templates and rejects invalid ones', () => {
    expect(() =>
      assertPrefixTemplate('JV/{PERIOD}/', 'fiscal-year'),
    ).not.toThrow();
    expect(() => assertPrefixTemplate('JV-', 'never')).not.toThrow();
    expect(() => assertPrefixTemplate('JV-', 'fiscal-year')).toThrow(
      NumberingRuleError,
    ); // would repeat
    expect(() => assertPrefixTemplate('JV {PERIOD}', 'fiscal-year')).toThrow(
      NumberingRuleError,
    ); // space
    expect(() => assertPrefixTemplate('JV/{YEAR}/', 'fiscal-year')).toThrow(
      NumberingRuleError,
    ); // unknown token
    expect(() =>
      assertPrefixTemplate('X'.repeat(30) + '{PERIOD}', 'fiscal-year'),
    ).toThrow(NumberingRuleError); // too long
  });
});
