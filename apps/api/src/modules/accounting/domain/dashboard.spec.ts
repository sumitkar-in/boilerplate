import { monthsOf, previousPeriod } from './dashboard';

describe('dashboard periods', () => {
  it('compares with the same number of days just before', () => {
    expect(previousPeriod('2026-04-01', '2026-04-30')).toEqual({
      from: '2026-03-02',
      to: '2026-03-31',
    });
  });

  it('clips months to the range, across a year end', () => {
    expect(monthsOf('2025-12-15', '2026-01-10')).toEqual([
      { month: '2025-12', from: '2025-12-15', to: '2025-12-31' },
      { month: '2026-01', from: '2026-01-01', to: '2026-01-10' },
    ]);
    expect(monthsOf('2020-01-01', '2026-01-10')).toHaveLength(12);
  });
});
