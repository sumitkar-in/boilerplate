import { balanceSheetByBranch, cellsOnTheirOwnSide } from './branch-columns';
import {
  UNASSIGNED,
  columnTotals,
  pivot,
  profitLossByBranch,
  trialBalanceByBranch,
  type LedgerNet,
} from './branch-columns';

const cell = (
  code: string,
  nature: string,
  branchKey: string,
  net: bigint,
): LedgerNet => ({
  ledgerId: code,
  code,
  name: code,
  nature,
  branchKey,
  net,
});
const cols = ['A', 'B', UNASSIGNED];
// A: cash 1000 / sales 1000, rent 300 paid in cash. B: cash 2500 / sales 2500. None: rent 400 paid in cash.
const cells = [
  cell('CASH', 'asset', 'A', 700n),
  cell('SAL', 'income', 'A', -1000n),
  cell('RENT', 'expense', 'A', 300n),
  cell('CASH', 'asset', 'B', 2500n),
  cell('SAL', 'income', 'B', -2500n),
  cell('CASH', 'asset', UNASSIGNED, -400n),
  cell('RENT', 'expense', UNASSIGNED, 400n),
];

describe('pivot', () => {
  it('gives each ledger one row with a zero in columns without movement, sorted by code', () => {
    const rows = pivot(cells, cols);
    expect(rows.map((r) => r.code)).toEqual(['CASH', 'RENT', 'SAL']);
    expect(rows[1].byBranch).toEqual({ A: 300n, B: 0n, none: 400n });
    expect(rows[0].total).toBe(2800n);
  });
  it('the row total is always the sum of its columns', () => {
    for (const r of pivot(cells, cols))
      expect(Object.values(r.byBranch).reduce((a, b) => a + b, 0n)).toBe(
        r.total,
      );
  });
});

describe('profitLossByBranch', () => {
  const pl = profitLossByBranch(cells, cols);
  it('counts income as credit minus debit and expense as debit minus credit', () => {
    expect(pl.income[0].byBranch).toEqual({ A: 1000n, B: 2500n, none: 0n });
    expect(pl.expense[0].byBranch).toEqual({ A: 300n, B: 0n, none: 400n });
  });
  it('profit per branch adds up to the consolidated profit', () => {
    expect(pl.profit.byBranch).toEqual({ A: 700n, B: 2500n, none: -400n });
    expect(pl.profit.total).toBe(2800n);
    expect(Object.values(pl.profit.byBranch).reduce((a, b) => a + b, 0n)).toBe(
      pl.profit.total,
    );
  });
  it('leaves balance sheet ledgers out', () => {
    expect([...pl.income, ...pl.expense].some((r) => r.code === 'CASH')).toBe(
      false,
    );
  });
});

describe('trialBalanceByBranch', () => {
  it('balances in every column and overall when each voucher is balanced', () => {
    const tb = trialBalanceByBranch(cells, cols);
    expect(tb.balanced).toBe(true);
    expect(tb.totals.byBranch).toEqual({ A: 0n, B: 0n, none: 0n });
  });
  it('reports an unbalanced column instead of hiding it', () => {
    const broken = [...cells, cell('CASH', 'asset', 'A', 1n)];
    expect(trialBalanceByBranch(broken, cols).balanced).toBe(false);
  });
});

describe('columnTotals', () => {
  it('is zero for no rows', () => {
    expect(columnTotals([], cols)).toEqual({
      byBranch: { A: 0n, B: 0n, none: 0n },
      total: 0n,
    });
  });
});

describe('balanceSheetByBranch', () => {
  const cell = (
    ledgerId: string,
    nature: string,
    branchKey: string,
    net: bigint,
  ) => ({
    ledgerId,
    code: ledgerId,
    name: ledgerId,
    nature,
    branchKey,
    net,
  });

  it('balances each branch with its profit to date', () => {
    const b = balanceSheetByBranch(
      [
        cell('cash', 'asset', 'a', 150n),
        cell('loan', 'liability', 'a', -100n),
        cell('sales', 'income', 'a', -50n),
      ],
      ['a', 'b'],
    );
    expect(b.assetTotals.byBranch).toEqual({ a: 150n, b: 0n });
    expect(b.profit.byBranch).toEqual({ a: 50n, b: 0n });
    expect(b.balanced).toBe(true);
  });
});

describe('advances by branch', () => {
  it('moves a customer advance to liabilities whole, and still balances', () => {
    const cell = (
      ledgerId: string,
      branchKey: string,
      net: bigint,
    ): LedgerNet => ({
      ledgerId,
      code: ledgerId,
      name: ledgerId,
      nature: 'asset',
      branchKey,
      net,
    });
    const cells = cellsOnTheirOwnSide(
      [
        cell('cash', 'a', 100n),
        cell('customer', 'a', -100n),
        cell('cash', 'b', -40n),
        cell('customer', 'b', 40n),
      ],
      new Map([['customer', 'receivable' as const]]),
    );
    const sheet = balanceSheetByBranch(cells, ['a', 'b']);
    expect(sheet.assetTotals.total).toBe(60n);
    expect(sheet.liabilityTotals.total).toBe(60n);
    expect(sheet.liabilityTotals.byBranch).toEqual({ a: 100n, b: -40n });
    expect(sheet.balanced).toBe(true);
  });
});
