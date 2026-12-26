import { occurrence, shiftDate } from './recurrence';

describe('occurrence', () => {
  it('clamps to a short month and returns to the original day', () => {
    expect(
      [0, 1, 2].map((n) => occurrence('2026-01-31', 'monthly', n)),
    ).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
  });
  it('steps days, quarters and leap years', () => {
    expect(occurrence('2026-12-29', 'weekly', 1)).toBe('2027-01-05');
    expect(occurrence('2026-11-30', 'quarterly', 1)).toBe('2027-02-28');
    expect(occurrence('2028-02-29', 'yearly', 1)).toBe('2029-02-28');
  });
});

describe('shiftDate', () => {
  it('keeps the gap between entry and due date', () => {
    expect(shiftDate('2026-04-15', '2026-04-01', '2026-05-01')).toBe(
      '2026-05-15',
    );
  });
});
