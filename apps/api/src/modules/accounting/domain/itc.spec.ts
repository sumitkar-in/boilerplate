import { claimDeadline, itcRoom, unpaidCredit } from './itc';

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

describe('limits on taking credit', () => {
  const rule = { claimUntil: { month: 11, day: 30 }, yearStartMonth: 4 };
  it('ends on 30 November after the year of the invoice', () => {
    expect(claimDeadline('2025-04-01', rule)).toBe('2026-11-30');
    expect(claimDeadline('2026-03-31', rule)).toBe('2026-11-30');
    expect(claimDeadline('2026-04-01', rule)).toBe('2027-11-30');
  });
  it('gives back the unpaid share, once', () => {
    const bill = { lineMinor: 180n, billMinor: 1180n, givenBackMinor: 0n };
    expect(unpaidCredit({ ...bill, outstandingMinor: 1180n })).toBe(180n);
    expect(unpaidCredit({ ...bill, outstandingMinor: 590n })).toBe(90n);
    expect(
      unpaidCredit({ ...bill, outstandingMinor: 590n, givenBackMinor: 90n }),
    ).toBe(0n);
    expect(unpaidCredit({ ...bill, outstandingMinor: 0n })).toBe(0n);
  });
});
