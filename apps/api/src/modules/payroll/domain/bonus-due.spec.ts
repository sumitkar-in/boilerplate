import { bonusDueOn } from './bonus-due';

describe('bonusDueOn', () => {
  it('counts whole months from the end of the accounting year', () => {
    expect(bonusDueOn('2025-04', 8)).toBe('2026-11-30');
    expect(bonusDueOn('2025-01', 2)).toBe('2026-02-28');
  });
});
