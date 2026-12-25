import { summarise } from './summary';

const day = (status: string, absentUnits = 0, unpaidLeaveUnits = 0) => ({
  status,
  absentUnits,
  unpaidLeaveUnits,
  overtimeMinutes: 0,
});

describe('attendance month summary', () => {
  it('adds absence to unpaid leave and totals overtime', () => {
    const days = [
      { ...day('present'), overtimeMinutes: 60 },
      day('half_day', 500),
      day('absent', 1000),
      day('leave', 0, 1000),
      { ...day('weekly_off'), overtimeMinutes: 120 },
    ];
    expect(summarise(days, 30)).toEqual({
      unpaidUnits: 2500,
      overtimeMinutes: 180,
      presentDays: 1,
    });
  });

  it('pays nothing when absence and unpaid leave cover every working day', () => {
    const days = [
      day('absent', 1000),
      day('weekly_off'),
      day('leave', 0, 1000),
    ];
    expect(summarise(days, 30).unpaidUnits).toBe(30000);
  });

  it('counts only the missed days when part of the month was not tracked', () => {
    const days = [day('not_tracked'), day('absent', 1000), day('absent', 1000)];
    expect(summarise(days, 31).unpaidUnits).toBe(2000);
  });
});
