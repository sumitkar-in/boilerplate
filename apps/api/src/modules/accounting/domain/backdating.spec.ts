import { backdateRefusal } from './backdating';

describe('backdateRefusal', () => {
  it('has no limit until one is set', () => {
    expect(backdateRefusal('2000-01-01', '2026-03-10', null)).toBeNull();
  });
  it('counts days back from today, across months', () => {
    expect(backdateRefusal('2026-02-28', '2026-03-10', 10)).toBeNull();
    expect(backdateRefusal('2026-02-27', '2026-03-10', 10)).toMatch(
      '2026-02-28',
    );
  });
  it('allows only today at zero', () => {
    expect(backdateRefusal('2026-03-10', '2026-03-10', 0)).toBeNull();
    expect(backdateRefusal('2026-03-09', '2026-03-10', 0)).not.toBeNull();
  });
});
