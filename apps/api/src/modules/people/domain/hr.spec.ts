import { FORMAT_PRESETS } from '../rules/presets';
import {
  HrRuleError,
  activeDays,
  validateRejoin,
  isActiveFor,
  maskIdentifier,
  normaliseIdentifier,
  statusFor,
  validateDates,
} from './hr';

describe('dates', () => {
  it('refuses a future joining date and a leaving date not after joining', () => {
    expect(() => validateDates('2027-01-01', null, '2026-12-13')).toThrow(
      HrRuleError,
    );
    expect(() =>
      validateDates('2026-01-01', '2026-01-01', '2026-12-13'),
    ).toThrow(HrRuleError);
    expect(() =>
      validateDates('2026-01-01', '2026-06-30', '2026-12-13'),
    ).not.toThrow();
    expect(() => validateDates('2026-02-30', null, '2026-12-13')).toThrow(
      HrRuleError,
    );
  });
  it('a leaving date makes the employee inactive', () => {
    expect(isActiveFor('2026-06-30')).toBe(false);
    expect(isActiveFor(null)).toBe(true);
  });
});

describe('identifiers', () => {
  it('normalises case and separators then checks the format', () => {
    expect(normaliseIdentifier(' abcde1234f ', FORMAT_PRESETS.tax_id)).toBe(
      'ABCDE1234F',
    );
    expect(
      normaliseIdentifier('1234 5678 9012', FORMAT_PRESETS.national_id),
    ).toBe('123456789012');
    expect(() => normaliseIdentifier('12345', FORMAT_PRESETS.tax_id)).toThrow(
      HrRuleError,
    );
  });
  it('masks all but the last characters', () => {
    expect(maskIdentifier('123456789012', 4)).toBe('********9012');
    expect(maskIdentifier('ABC', 4)).toBe('ABC');
  });
});

describe('payroll status', () => {
  it('uses the latest entry not after the month', () => {
    const e = [
      { effectiveMonth: '2026-01', status: 'payroll' },
      { effectiveMonth: '2026-06', status: 'non_payroll' },
    ];
    expect(statusFor(e, '2026-03')?.status).toBe('payroll');
    expect(statusFor(e, '2026-06')?.status).toBe('non_payroll');
    expect(statusFor(e, '2025-12')).toBeUndefined();
  });
});

describe('stints', () => {
  const stints = [
    { joinedOn: '2025-01-10', leftOn: '2025-06-30' },
    { joinedOn: '2025-09-15', leftOn: null },
  ];
  it('a rejoin needs the last stint closed and a later date', () => {
    const closed = [stints[0]];
    expect(() =>
      validateRejoin(closed, '2025-09-15', '2026-12-13'),
    ).not.toThrow();
    expect(() => validateRejoin(closed, '2025-06-30', '2026-12-13')).toThrow(
      HrRuleError,
    );
    expect(() => validateRejoin(stints, '2026-01-01', '2026-12-13')).toThrow(
      /still employed/,
    );
    expect(() => validateRejoin(closed, '2999-01-01', '2026-12-13')).toThrow(
      HrRuleError,
    );
  });
  it('counts the days inside any stint, both ends included', () => {
    expect(activeDays(stints, '2025-06-01', '2025-06-30')).toBe(30);
    expect(activeDays(stints, '2025-07-01', '2025-08-31')).toBe(0);
    expect(activeDays(stints, '2025-09-01', '2025-09-30')).toBe(16);
    expect(
      activeDays(
        [{ joinedOn: '2025-01-10', leftOn: '2025-01-20' }],
        '2025-01-01',
        '2025-01-31',
      ),
    ).toBe(11);
  });
});
