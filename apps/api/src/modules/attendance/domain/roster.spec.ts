import { overlapsNext, rotate } from './roster';

describe('rosters', () => {
  it('repeats a cycle from an offset', () => {
    const dates = ['d1', 'd2', 'd3', 'd4'];
    expect(rotate(['a', 'b', null], dates, 1).map((d) => d.shiftId)).toEqual([
      'b',
      null,
      'a',
      'b',
    ]);
  });

  it('spots a night shift running into an early one', () => {
    const night = [{ start: 1320, end: 1860 }];
    expect(overlapsNext(night, [{ start: 360, end: 840 }])).toBe(true);
    expect(overlapsNext(night, [{ start: 540, end: 1080 }])).toBe(false);
  });
});
