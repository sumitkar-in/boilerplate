import { lastDayOfWeek, weekStartOf } from './week';

describe('timesheet weeks', () => {
  it("starts on the company's day, across months and years", () => {
    // 2027-01-01 is a Friday.
    expect(weekStartOf('2027-01-01', 'monday')).toBe('2026-12-28');
    expect(weekStartOf('2027-01-01', 'sunday')).toBe('2026-12-27');
    expect(weekStartOf('2026-12-28', 'monday')).toBe('2026-12-28');
    expect(lastDayOfWeek('2026-12-28')).toBe('2027-01-03');
  });
});
