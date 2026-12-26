import { itcRoom } from './itc';

const a = (kind: 'reversal' | 'reclaim', n: number, posted = true) => ({
  kind,
  amountMinor: BigInt(n),
  posted,
});

describe('input tax credit room', () => {
  it('never reverses more than the line or reclaims more than was reversed', () => {
    expect(itcRoom(100n, [])).toMatchObject({
      reversibleMinor: 100n,
      reclaimableMinor: 0n,
    });
    expect(itcRoom(100n, [a('reversal', 60), a('reclaim', 20)])).toMatchObject({
      reversibleMinor: 60n,
      reclaimableMinor: 40n,
    });
  });

  it('holds what waits for approval', () => {
    expect(
      itcRoom(100n, [a('reversal', 60, false), a('reversal', 10)]),
    ).toMatchObject({
      reversibleMinor: 30n,
      reclaimableMinor: 10n,
      pendingMinor: 60n,
    });
    expect(
      itcRoom(100n, [a('reversal', 100), a('reclaim', 50, false)]),
    ).toMatchObject({ reversibleMinor: 0n, reclaimableMinor: 50n });
  });
});
