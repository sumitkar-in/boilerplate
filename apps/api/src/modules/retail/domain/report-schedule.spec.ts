import { previousPeriod } from './report-schedule';

describe('previousPeriod', () => {
  it('takes yesterday for a daily report', () => {
    expect(previousPeriod('daily', '2026-03-01')).toEqual({
      from: '2026-02-28',
      to: '2026-02-28',
    });
  });

  it('takes the last Monday to Sunday, also when run on a Sunday or Monday', () => {
    const week = { from: '2026-12-14', to: '2026-12-20' };
    expect(previousPeriod('weekly', '2026-12-21')).toEqual(week);
    expect(previousPeriod('weekly', '2026-12-27')).toEqual(week);
  });

  it('takes the whole previous month, across a year', () => {
    expect(previousPeriod('monthly', '2027-01-15')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });
});
