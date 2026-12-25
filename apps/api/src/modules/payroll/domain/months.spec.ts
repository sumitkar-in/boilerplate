import { addMonths } from './months';

describe('addMonths', () => {
  it('rolls over the year', () => {
    expect(addMonths('2026-12', 0)).toBe('2026-12');
    expect(addMonths('2026-12', 2)).toBe('2027-02');
  });
});
