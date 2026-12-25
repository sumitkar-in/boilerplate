import { addDays, occurrence, upcoming } from './recurrence';

describe('repeating tasks', () => {
  it('keeps a month end from drifting', () => {
    expect(occurrence('2027-01-31', 'monthly', 1, 1)).toBe('2027-02-28');
    expect(occurrence('2027-01-31', 'monthly', 1, 2)).toBe('2027-03-31');
  });

  it('counts days and weeks', () => {
    expect(occurrence('2027-01-01', 'daily', 3, 2)).toBe('2027-01-07');
    expect(occurrence('2027-01-01', 'weekly', 2, 1)).toBe('2027-01-15');
    expect(addDays('2027-01-30', 3)).toBe('2027-02-02');
  });

  it('skips what was missed', () => {
    expect(upcoming('2027-01-01', 'daily', 1, 0, '2027-01-10')).toEqual({
      runs: 10,
      nextOn: '2027-01-11',
    });
  });
});
