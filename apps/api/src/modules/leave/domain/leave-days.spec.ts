import {
  countLeaveUnits,
  hourUnits,
  isWorkingDay,
  leaveDates,
  leaveYearOf,
} from './leave-days';

// 2026-12-25 is a Friday.
const calendar = { weeklyOff: [0, 6], holidays: new Set(['2026-12-25']) };

describe('leave days', () => {
  it('skips weekly offs and holidays', () => {
    expect(
      countLeaveUnits('2026-12-24', '2026-12-28', false, calendar, false),
    ).toBe(2000);
  });

  it('counts enclosed days off under the sandwich rule, not the ends', () => {
    expect(
      countLeaveUnits('2026-12-24', '2026-12-28', false, calendar, true),
    ).toBe(5000);
    expect(
      countLeaveUnits('2026-12-24', '2026-12-27', false, calendar, true),
    ).toBe(1000);
  });

  it('handles half days and empty ranges', () => {
    expect(
      countLeaveUnits('2026-12-24', '2026-12-24', true, calendar, false),
    ).toBe(500);
    expect(() =>
      countLeaveUnits('2026-12-25', '2026-12-27', false, calendar, false),
    ).toThrow();
    expect(() =>
      countLeaveUnits('2026-12-23', '2026-12-24', true, calendar, false),
    ).toThrow();
  });

  it('counts hours as a part of the day', () => {
    expect(hourUnits(2, 480)).toBe(250);
    expect(() => hourUnits(8, 480)).toThrow();
    expect(isWorkingDay('2026-12-24', calendar)).toBe(true);
    expect(isWorkingDay('2026-12-25', calendar)).toBe(false);
  });

  it('lets a personal plan override the company calendar', () => {
    const own = {
      ...calendar,
      overrides: new Map([
        ['2026-12-24', true],
        ['2026-12-25', false],
      ]),
    };
    expect(isWorkingDay('2026-12-24', own)).toBe(false);
    expect(isWorkingDay('2026-12-25', own)).toBe(true);
  });

  it('lists the dates a request takes, trimming days off at the ends', () => {
    const off = { weeklyOff: [0, 6], holidays: new Set<string>() };
    // 2026-11-01 is a Sunday.
    expect(leaveDates('2026-11-01', '2026-11-09', off, true)).toHaveLength(8);
    expect(leaveDates('2026-11-01', '2026-11-09', off, false)).toHaveLength(6);
    expect(leaveDates('2026-11-07', '2026-11-08', off, true)).toEqual([]);
  });

  it('names the leave year by its starting calendar year', () => {
    expect(leaveYearOf('2027-03-31', 4)).toBe(2026);
    expect(leaveYearOf('2027-04-01', 4)).toBe(2027);
    expect(leaveYearOf('2027-01-01', 1)).toBe(2027);
  });
});
