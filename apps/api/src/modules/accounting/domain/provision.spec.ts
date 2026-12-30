import { dueStages, lessOnAccount, requiredProvision } from './provision';

describe('bad debt provision', () => {
  it('rounds once, on the total', () => {
    expect(requiredProvision([333n, 333n], [50, 50])).toBe(3n);
    expect(requiredProvision([1000n, 500n], [0, 10000])).toBe(500n);
    expect(requiredProvision([], [])).toBe(0n);
  });

  it('asks for one mail per new stage', () => {
    expect(dueStages([7, 30], 6, new Set())).toEqual([]);
    expect(dueStages([7, 30], 8, new Set())).toEqual([7]);
    expect(dueStages([7, 30], 40, new Set())).toEqual([7, 30]);
    expect(dueStages([7, 30], 40, new Set([30]))).toEqual([]);
    expect(dueStages([7, 30], 40, new Set([7]))).toEqual([30]);
  });
});

describe('money on account', () => {
  it('pays the oldest debt first and never more than the debt', () => {
    expect(lessOnAccount([100n, 50n, 30n], 60n)).toEqual([100n, 20n, 0n]);
    expect(lessOnAccount([100n, 50n], 500n)).toEqual([0n, 0n]);
    expect(lessOnAccount([100n, 50n], -5n)).toEqual([100n, 50n]);
  });
});
