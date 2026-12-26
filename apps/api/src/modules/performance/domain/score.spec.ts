import { averageScore, goalScore } from './score';

describe('scores', () => {
  it('averages the ratings given', () => {
    expect(averageScore([{ score: 3 }, { score: 4 }, { score: 4 }])).toBe(3.67);
    expect(averageScore([])).toBeNull();
  });
  it('weights goal progress', () => {
    expect(
      goalScore([
        { progress: 100, weight: 75 },
        { progress: 0, weight: 25 },
      ]),
    ).toBe(75);
  });
  it('leaves an unweighted goal out when others are weighted', () => {
    expect(
      goalScore([
        { progress: 40, weight: 10 },
        { progress: 100, weight: 0 },
      ]),
    ).toBe(40);
  });
  it('counts goals the same when none is weighted', () => {
    expect(
      goalScore([
        { progress: 50, weight: 0 },
        { progress: 100, weight: 0 },
      ]),
    ).toBe(75);
    expect(goalScore([])).toBeNull();
  });
});
