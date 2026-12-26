import { criticalPath } from './critical-path';

const tasks = (spec: Record<string, number>) =>
  Object.entries(spec).map(([id, duration]) => ({ id, duration }));
const link = (from: string, to: string) => ({ from, to });

describe('critical path', () => {
  it('follows the longest chain and leaves the slack out', () => {
    expect(
      criticalPath(tasks({ a: 3, b: 5, c: 2, d: 1 }), [
        link('a', 'b'),
        link('a', 'c'),
        link('b', 'd'),
        link('c', 'd'),
      ]),
    ).toEqual({ ids: ['a', 'b', 'd'], length: 9, cycle: false });
  });

  it('leaves circles out instead of looping', () => {
    expect(
      criticalPath(tasks({ a: 2, b: 2, c: 2 }), [
        link('b', 'c'),
        link('c', 'b'),
      ]),
    ).toEqual({ ids: ['a'], length: 2, cycle: true });
    expect(criticalPath([], [])).toEqual({ ids: [], length: 0, cycle: false });
  });
});
