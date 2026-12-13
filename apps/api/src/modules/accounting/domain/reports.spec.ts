import {
  ReportRangeError,
  assertRange,
  signed,
  sumTrialBalance,
  toBalance,
  trialBalanceRow,
} from './reports';

describe('balances', () => {
  it('signs and sides', () => {
    expect(signed(500n, 200n)).toBe(300n);
    expect(toBalance(300n)).toEqual({ minor: 300n, side: 'Dr' });
    expect(toBalance(-300n)).toEqual({ minor: 300n, side: 'Cr' });
    expect(toBalance(0n)).toEqual({ minor: 0n, side: '' });
  });

  it('keeps amounts beyond 2^53 exact', () => {
    const big = 9_007_199_254_740_993n;
    expect(toBalance(signed(big, 1n))).toEqual({ minor: big - 1n, side: 'Dr' });
  });
});

describe('trialBalanceRow', () => {
  it('rolls an opening balance forward and shows each balance net on one side', () => {
    expect(
      trialBalanceRow({ opening: 1000n, debit: 300n, credit: 800n }),
    ).toEqual({
      openingDebit: 1000n,
      openingCredit: 0n,
      debit: 300n,
      credit: 800n,
      closingDebit: 500n,
      closingCredit: 0n,
    });
    expect(
      trialBalanceRow({ opening: -1000n, debit: 0n, credit: 50n }),
    ).toEqual({
      openingDebit: 0n,
      openingCredit: 1000n,
      debit: 0n,
      credit: 50n,
      closingDebit: 0n,
      closingCredit: 1050n,
    });
  });

  it('flips sides when the movement crosses zero, and shows a nil balance on neither side', () => {
    const r = trialBalanceRow({ opening: 100n, debit: 0n, credit: 250n });
    expect([r.closingDebit, r.closingCredit]).toEqual([0n, 150n]);
    const z = trialBalanceRow({ opening: 100n, debit: 0n, credit: 100n });
    expect([z.closingDebit, z.closingCredit]).toEqual([0n, 0n]);
  });
});

describe('sumTrialBalance', () => {
  it('balances when the books do', () => {
    // Dr cash 1000 / Cr capital 1000, then Dr rent 200 / Cr cash 200
    const rows = [
      trialBalanceRow({ opening: 0n, debit: 1000n, credit: 200n }),
      trialBalanceRow({ opening: 0n, debit: 0n, credit: 1000n }),
      trialBalanceRow({ opening: 0n, debit: 200n, credit: 0n }),
    ];
    const t = sumTrialBalance(rows);
    expect(t).toMatchObject({
      debit: 1200n,
      credit: 1200n,
      closingDebit: 1000n,
      closingCredit: 1000n,
      balanced: true,
    });
  });

  it('reports a break instead of hiding it', () => {
    const t = sumTrialBalance([
      trialBalanceRow({ opening: 0n, debit: 100n, credit: 0n }),
      trialBalanceRow({ opening: 0n, debit: 0n, credit: 99n }),
    ]);
    expect(t.balanced).toBe(false);
  });

  it('is balanced and zero for no rows', () => {
    expect(sumTrialBalance([]).balanced).toBe(true);
  });
});

describe('assertRange', () => {
  it('accepts open and closed ranges', () => {
    expect(() => assertRange()).not.toThrow();
    expect(() => assertRange('2026-04-01')).not.toThrow();
    expect(() => assertRange(undefined, '2027-03-31')).not.toThrow();
    expect(() => assertRange('2026-04-01', '2026-04-01')).not.toThrow();
  });
  it('rejects bad dates and inverted ranges', () => {
    expect(() => assertRange('2026-02-30')).toThrow(ReportRangeError);
    expect(() => assertRange('nope')).toThrow(ReportRangeError);
    expect(() => assertRange(undefined, '2026-13-01')).toThrow(
      ReportRangeError,
    );
    expect(() => assertRange('2026-05-02', '2026-05-01')).toThrow(/after/);
  });
});
