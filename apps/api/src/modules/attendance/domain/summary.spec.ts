import { summarise } from './summary';

let date = 0;
const day = (status: string, absentUnits = 0, unpaidLeaveUnits = 0) => ({
  workDate: `2026-11-${String((date += 1)).padStart(2, '0')}`,
  shiftId: 'general',
  status,
  absentUnits,
  unpaidLeaveUnits,
  workedMinutes: 0,
  overtimeMinutes: 0,
});

describe('attendance month summary', () => {
  it('adds absence to unpaid leave and totals what was worked', () => {
    const days = [
      { ...day('present'), workedMinutes: 540, overtimeMinutes: 60 },
      day('half_day', 500),
      day('absent', 1000),
      day('leave', 0, 1000),
      { ...day('weekly_off'), overtimeMinutes: 120 },
    ];
    expect(summarise(days, 30)).toMatchObject({
      unpaidUnits: 2500,
      overtimeMinutes: 180,
      presentDays: 1,
      workedMinutes: 540,
      shiftDays: { general: 2 },
      paidDayUnits: 1500,
      regularMinutes: 480,
      otWorkingMinutes: 0,
    });
  });

  it('pays overtime only as far as it was both worked and approved', () => {
    const days = [
      { ...day('present'), overtimeMinutes: 60 },
      { ...day('weekly_off'), overtimeMinutes: 120 },
      { ...day('holiday'), overtimeMinutes: 30 },
    ];
    const approved = new Map(days.map((d, i) => [d.workDate, [90, 100, 0][i]]));
    expect(summarise(days, 30, approved)).toMatchObject({
      otWorkingMinutes: 60,
      otWeeklyOffMinutes: 100,
      otHolidayMinutes: 0,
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
