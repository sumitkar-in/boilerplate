import {
  pickPrice,
  pointsBalance,
  returnShare,
  type PointsEntry,
} from './customer';

const price = (who: object, validFrom: string, priceMinor: bigint) => ({
  partyId: null,
  groupId: null,
  validFrom,
  priceMinor,
  ...who,
});

describe('pickPrice by branch', () => {
  const rows = [
    price({ branchId: 'north' }, '2026-01-01', 95n),
    price({ groupId: 'g' }, '2026-01-01', 90n),
    price({ groupId: 'g', branchId: 'north' }, '2026-01-01', 88n),
    price({ partyId: 'p' }, '2026-01-01', 80n),
  ];
  const on = '2026-06-01';

  it('puts the customer before the group before the branch', () => {
    const north = { branchId: 'north' };
    expect(pickPrice(rows, { ...north, partyId: 'p', groupId: 'g' }, on)).toBe(
      80n,
    );
    expect(pickPrice(rows, { ...north, partyId: 'x', groupId: 'g' }, on)).toBe(
      88n,
    );
    expect(pickPrice(rows, north, on)).toBe(95n);
  });

  it('never applies a price of another branch', () => {
    expect(pickPrice(rows, { groupId: 'g', branchId: 'south' }, on)).toBe(90n);
    expect(pickPrice(rows, { branchId: 'south' }, on)).toBeNull();
    expect(pickPrice(rows, {}, on)).toBeNull();
  });
});

describe('pickPrice', () => {
  const rows = [
    price({ groupId: 'g' }, '2026-01-01', 90n),
    price({ partyId: 'p' }, '2026-02-01', 80n),
    price({ partyId: 'p' }, '2026-03-01', 70n),
  ];
  const me = { partyId: 'p', groupId: 'g' };

  it('takes the latest own price that has started, then the group price', () => {
    expect(pickPrice(rows, me, '2026-03-01')).toBe(70n);
    expect(pickPrice(rows, me, '2026-02-15')).toBe(80n);
    expect(pickPrice(rows, me, '2026-01-15')).toBe(90n);
    expect(pickPrice(rows, me, '2025-12-31')).toBeNull();
    expect(
      pickPrice(rows, { partyId: 'x', groupId: null }, '2026-03-01'),
    ).toBeNull();
  });
});

describe('pointsBalance', () => {
  const entry = (
    kind: PointsEntry['kind'],
    points: number,
    billId: string,
    entryDate: string,
    expiresOn: string | null = null,
  ): PointsEntry => ({ kind, points, billId, entryDate, expiresOn });

  it('spends the points that lapse soonest and drops lapsed ones', () => {
    const rows = [
      entry('earn', 10, 'a', '2026-01-01', '2026-01-31'),
      entry('earn', 10, 'b', '2026-01-02'),
      entry('redeem', -4, 'c', '2026-01-03'),
    ];
    expect(pointsBalance(rows, '2026-01-31')).toBe(16);
    expect(pointsBalance(rows, '2026-02-01')).toBe(10);
  });

  it('goes below nil when spent points are taken back, and recovers from later earnings', () => {
    const rows = [
      entry('earn', 10, 'a', '2026-01-01'),
      entry('redeem', -10, 'b', '2026-01-02'),
      entry('reverse', -10, 'a', '2026-01-03'),
    ];
    expect(pointsBalance(rows, '2026-01-03')).toBe(-10);
    expect(
      pointsBalance(
        [...rows, entry('earn', 25, 'c', '2026-01-04')],
        '2026-01-04',
      ),
    ).toBe(15);
  });
});

describe('returnShare', () => {
  it('adds up to the whole over returns in pieces', () => {
    const first = returnShare(10, 300n, 0n, 100n);
    const second = returnShare(10, 300n, 100n, 100n);
    const third = returnShare(10, 300n, 200n, 100n);
    expect(first + second + third).toBe(10);
  });
});
