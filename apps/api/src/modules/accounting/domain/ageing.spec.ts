import {
  AgeingError,
  ageBills,
  bucketIndex,
  bucketLabels,
  daysBetween,
  parseEdges,
  validateEdges,
} from './ageing';

describe('daysBetween', () => {
  it('counts calendar days across months, years and leap days', () => {
    expect(daysBetween('2026-06-01', '2026-06-01')).toBe(0);
    expect(daysBetween('2026-06-01', '2026-07-01')).toBe(30);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-07-01', '2026-06-01')).toBe(-30);
  });
});

describe('parseEdges', () => {
  it('defaults to 30, 60, 90', () => {
    expect(parseEdges()).toEqual([30, 60, 90]);
    expect(parseEdges('')).toEqual([30, 60, 90]);
  });
  it('accepts ascending whole days and rejects the rest', () => {
    expect(parseEdges('15, 45')).toEqual([15, 45]);
    for (const bad of [
      '0',
      '30,30',
      '60,30',
      '1.5',
      'a',
      '3651',
      '1,2,3,4,5,6,7',
    ]) {
      expect(() => parseEdges(bad)).toThrow(AgeingError);
    }
  });
});

describe('buckets', () => {
  const edges = [30, 60, 90];
  it('labels them', () => {
    expect(bucketLabels(edges)).toEqual([
      'current',
      '1-30',
      '31-60',
      '61-90',
      '90+',
    ]);
  });
  it('puts a bill due today or later in current, and each boundary day in the lower bucket', () => {
    const asOf = '2026-09-30';
    expect(bucketIndex('2026-09-30', asOf, edges)).toBe(0);
    expect(bucketIndex('2026-10-15', asOf, edges)).toBe(0);
    expect(bucketIndex('2026-09-29', asOf, edges)).toBe(1); // 1 day past due
    expect(bucketIndex('2026-08-31', asOf, edges)).toBe(1); // 30 days
    expect(bucketIndex('2026-08-30', asOf, edges)).toBe(2); // 31 days
    expect(bucketIndex('2026-08-01', asOf, edges)).toBe(2); // 60 days
    expect(bucketIndex('2026-07-31', asOf, edges)).toBe(3); // 61 days
    expect(bucketIndex('2026-07-02', asOf, edges)).toBe(3); // 90 days
    expect(bucketIndex('2026-07-01', asOf, edges)).toBe(4); // 91 days
  });
});

describe('ageBills', () => {
  it('sums per party and bucket, ignores settled bills, and totals exactly', () => {
    const r = ageBills(
      [
        { partyId: 'p1', dueDate: '2026-10-05', outstanding: 100n },
        { partyId: 'p1', dueDate: '2026-09-20', outstanding: 40n },
        {
          partyId: 'p2',
          dueDate: '2026-05-01',
          outstanding: 9_007_199_254_740_993n,
        },
        { partyId: 'p2', dueDate: '2026-05-01', outstanding: 0n },
      ],
      '2026-09-30',
      [30, 60, 90],
    );
    expect(r.rows.find((x) => x.partyId === 'p1')).toEqual({
      partyId: 'p1',
      buckets: [100n, 40n, 0n, 0n, 0n],
      total: 140n,
    });
    expect(r.rows.find((x) => x.partyId === 'p2')!.buckets[4]).toBe(
      9_007_199_254_740_993n,
    );
    expect(r.total).toBe(140n + 9_007_199_254_740_993n);
    expect(r.totals.reduce((a, x) => a + x, 0n)).toBe(r.total);
  });
  it('rejects an impossible date', () => {
    expect(() => ageBills([], '2026-02-30', [30])).toThrow(AgeingError);
  });
});

describe('edges from the tenant setting', () => {
  it('uses the tenant edges when the request gives none, and the request wins when it does', () => {
    expect(parseEdges(undefined, [15, 45])).toEqual([15, 45]);
    expect(parseEdges('', [15, 45])).toEqual([15, 45]);
    expect(parseEdges('10,20', [15, 45])).toEqual([10, 20]);
  });
  it('validates the same way for a setting as for a request', () => {
    expect(validateEdges([7, 14, 30])).toEqual([7, 14, 30]);
    for (const bad of [
      [],
      [0],
      [30, 30],
      [60, 30],
      [1.5],
      [3651],
      [1, 2, 3, 4, 5, 6, 7],
    ]) {
      expect(() => validateEdges(bad)).toThrow(AgeingError);
    }
  });
});
