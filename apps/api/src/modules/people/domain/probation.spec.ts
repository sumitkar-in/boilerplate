import { addMonths } from './probation';

describe('addMonths', () => {
  it('keeps the day, clamping to the end of a shorter month', () => {
    expect(addMonths('2026-04-15', 6)).toBe('2026-10-15');
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29');
    expect(addMonths('2026-01-10', 0)).toBe('2026-01-10');
  });
});
