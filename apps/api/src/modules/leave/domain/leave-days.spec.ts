import { countHalfDays, leaveYearOf } from './leave-days';

// 2026-12-25 is a Friday.
const calendar = { weeklyOff: [0, 6], holidays: new Set(['2026-12-25']) };

describe('leave days', () => {
  it('skips weekly offs and holidays', () => {
    expect(
      countHalfDays('2026-12-24', '2026-12-28', false, calendar, false),
    ).toBe(4);
  });

  it('counts enclosed days off under the sandwich rule, not the ends', () => {
    expect(
      countHalfDays('2026-12-24', '2026-12-28', false, calendar, true),
    ).toBe(10);
    expect(
      countHalfDays('2026-12-24', '2026-12-27', false, calendar, true),
    ).toBe(2);
  });

  it('handles half days and empty ranges', () => {
    expect(
      countHalfDays('2026-12-24', '2026-12-24', true, calendar, false),
    ).toBe(1);
    expect(() =>
      countHalfDays('2026-12-25', '2026-12-27', false, calendar, false),
    ).toThrow();
    expect(() =>
      countHalfDays('2026-12-23', '2026-12-24', true, calendar, false),
    ).toThrow();
  });

  it('names the leave year by its starting calendar year', () => {
    expect(leaveYearOf('2027-03-31', 4)).toBe(2026);
    expect(leaveYearOf('2027-04-01', 4)).toBe(2027);
    expect(leaveYearOf('2027-01-01', 1)).toBe(2027);
  });
});
