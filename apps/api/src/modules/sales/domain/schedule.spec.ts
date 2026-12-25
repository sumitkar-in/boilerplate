import { runDate } from './schedule';

describe('recurring run dates', () => {
  it('keeps the day of month across short months', () => {
    expect([1, 2, 3].map((n) => runDate('2027-01-31', 'monthly', n))).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });

  it('steps days and weeks over a year end', () => {
    expect(runDate('2026-12-31', 'daily', 1)).toBe('2027-01-01');
    expect(runDate('2026-12-28', 'weekly', 1)).toBe('2027-01-04');
  });
});
