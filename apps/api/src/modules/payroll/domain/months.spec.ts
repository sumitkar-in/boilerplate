import { addMonths, weekParts } from './months';

describe('addMonths', () => {
  it('rolls over the year', () => {
    expect(addMonths('2026-12', 0)).toBe('2026-12');
    expect(addMonths('2026-12', 2)).toBe('2027-02');
  });
});

describe('weekParts', () => {
  it('keeps a week inside one month whole', () => {
    expect(weekParts('2026-12-07')).toEqual([
      { month: '2026-12', from: '2026-12-07', to: '2026-12-13' },
    ]);
  });
  it('cuts a week where the month changes', () => {
    expect(weekParts('2026-09-28')).toEqual([
      { month: '2026-09', from: '2026-09-28', to: '2026-09-30' },
      { month: '2026-10', from: '2026-10-01', to: '2026-10-04' },
    ]);
  });
  it('cuts across a year', () => {
    expect(weekParts('2026-12-29')).toEqual([
      { month: '2026-12', from: '2026-12-29', to: '2026-12-31' },
      { month: '2027-01', from: '2027-01-01', to: '2027-01-04' },
    ]);
  });
});
