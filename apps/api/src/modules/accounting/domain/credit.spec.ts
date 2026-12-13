import {
  addDays,
  creditWarning,
  dueDateFromCreditDays,
  creditDaysBetween,
} from './credit';

describe('credit days', () => {
  it('adds calendar days across months, years and leap days', () => {
    expect(addDays('2026-01-31', 30)).toBe('2026-03-02');
    expect(addDays('2026-12-15', 30)).toBe('2027-01-14');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-06-01', 0)).toBe('2026-06-01');
  });
  it('defaults the due date only when the party has credit days', () => {
    expect(dueDateFromCreditDays('2026-06-01', 45)).toBe('2026-07-16');
    expect(dueDateFromCreditDays('2026-06-01', 0)).toBe('2026-06-01');
    expect(dueDateFromCreditDays('2026-06-01', null)).toBeUndefined();
    expect(creditDaysBetween('2026-06-01', '2026-07-16')).toBe(45);
  });
});

describe('creditWarning', () => {
  const base = { limitCurrency: 'INR', currency: 'INR' };
  it('warns only when the exposure is above the limit', () => {
    expect(
      creditWarning({ ...base, limitMinor: 1000n, exposureMinor: 1001n }),
    ).toMatchObject({ code: 'credit_limit_exceeded', exposureMinor: 1001n });
    expect(
      creditWarning({ ...base, limitMinor: 1000n, exposureMinor: 1000n }),
    ).toBeNull();
    expect(
      creditWarning({ ...base, limitMinor: 0n, exposureMinor: 1n }),
    ).not.toBeNull();
  });
  it('gives none without a limit or in another currency', () => {
    expect(
      creditWarning({ ...base, limitMinor: null, exposureMinor: 9n }),
    ).toBeNull();
    expect(
      creditWarning({
        limitMinor: 1n,
        limitCurrency: 'USD',
        currency: 'INR',
        exposureMinor: 9n,
      }),
    ).toBeNull();
  });
});
