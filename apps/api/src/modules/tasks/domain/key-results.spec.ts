import { goalPercent, percent } from './key-results';

describe('key results', () => {
  it('measures progress either way and stays within bounds', () => {
    expect(percent({ start: 0, target: 200, current: 50 })).toBe(25);
    expect(percent({ start: 10, target: 2, current: 6 })).toBe(50);
    expect(percent({ start: 0, target: 10, current: 40 })).toBe(100);
    expect(percent({ start: 5, target: 10, current: 1 })).toBe(0);
    expect(percent({ start: 3, target: 3, current: 3 })).toBe(100);
  });

  it('averages them for the goal', () => {
    expect(goalPercent([])).toBeNull();
    expect(
      goalPercent([
        { start: 0, target: 10, current: 10 },
        { start: 0, target: 10, current: 0 },
      ]),
    ).toBe(50);
  });
});
