import { progressPercent } from './progress';

describe('progressPercent', () => {
  it('measures from the start to the target', () => {
    expect(progressPercent(20, 120, 45)).toBe(25);
  });
  it('counts downwards when the target is lower', () => {
    expect(progressPercent(10, 2, 6)).toBe(50);
  });
  it('stays between 0 and 100', () => {
    expect(progressPercent(0, 10, 30)).toBe(100);
    expect(progressPercent(0, 10, -1)).toBe(0);
  });
  it('is all or nothing when there is no distance', () => {
    expect(progressPercent(5, 5, 5)).toBe(100);
    expect(progressPercent(5, 5, 4)).toBe(0);
  });
});
