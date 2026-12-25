import { summarise } from './summary';

const day = (status: string, absentUnits = 0, overtimeMinutes = 0) => ({
  status,
  absentUnits,
  overtimeMinutes,
});

describe('attendance month summary', () => {
  it('adds absence to unpaid leave and totals overtime', () => {
    const days = [
      day('present', 0, 60),
      day('half_day', 500),
      day('absent', 1000),
      day('weekly_off', 0, 120),
    ];
    expect(summarise(days, 1000, 30)).toEqual({
      unpaidUnits: 2500,
      overtimeMinutes: 180,
      presentDays: 1,
    });
  });

  it('pays nothing when every working day was missed', () => {
    const days = [day('absent', 1000), day('weekly_off'), day('absent', 1000)];
    expect(summarise(days, 0, 30).unpaidUnits).toBe(30000);
    expect(summarise([day('not_tracked')], 0, 30).unpaidUnits).toBe(0);
  });
});
