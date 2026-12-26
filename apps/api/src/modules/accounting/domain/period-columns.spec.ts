import { periodColumns, yearEarlier } from './period-columns';

const range = { from: '2026-05-15', to: '2026-08-10' };

describe('period columns', () => {
  it('cuts months and clips the ends', () => {
    expect(periodColumns(range, 'month', 4, 12)).toEqual([
      { from: '2026-05-15', to: '2026-05-31' },
      { from: '2026-06-01', to: '2026-06-30' },
      { from: '2026-07-01', to: '2026-07-31' },
      { from: '2026-08-01', to: '2026-08-10' },
    ]);
  });

  it('starts quarters and years with the fiscal year', () => {
    expect(periodColumns(range, 'quarter', 4, 12).map((c) => c.to)).toEqual([
      '2026-06-30',
      '2026-08-10',
    ]);
    expect(
      periodColumns({ from: '2026-02-01', to: '2026-05-31' }, 'year', 4, 12),
    ).toEqual([
      { from: '2026-02-01', to: '2026-03-31' },
      { from: '2026-04-01', to: '2026-05-31' },
    ]);
  });

  it('refuses more columns than allowed', () => {
    expect(() => periodColumns(range, 'month', 4, 3)).toThrow(
      'More than 3 columns',
    );
  });

  it('goes back a year, keeping month ends', () => {
    expect(yearEarlier('2029-02-28')).toBe('2028-02-29');
    expect(yearEarlier('2028-02-29')).toBe('2027-02-28');
    expect(yearEarlier('2026-05-15')).toBe('2025-05-15');
  });
});
