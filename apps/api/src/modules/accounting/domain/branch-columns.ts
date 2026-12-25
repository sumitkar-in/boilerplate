/** The column key of vouchers that carry no branch. */
export const UNASSIGNED = 'none';

export type LedgerNet = {
  ledgerId: string;
  code: string;
  name: string;
  nature: string;
  /** A branch id, or UNASSIGNED. */
  branchKey: string;
  /** Debit minus credit over the range, in minor units. */
  net: bigint;
};

export type ColumnRow = {
  ledgerId: string;
  code: string;
  name: string;
  nature: string;
  byBranch: Record<string, bigint>;
  total: bigint;
};

/** One row per ledger with its amount in every column and across all of them. Columns with no movement read 0. */
export function pivot(
  cells: readonly LedgerNet[],
  columns: readonly string[],
  sign: (nature: string) => 1n | -1n = () => 1n,
): ColumnRow[] {
  const rows = new Map<string, ColumnRow>();
  for (const c of cells) {
    let row = rows.get(c.ledgerId);
    if (!row) {
      row = {
        ledgerId: c.ledgerId,
        code: c.code,
        name: c.name,
        nature: c.nature,
        byBranch: Object.fromEntries(columns.map((k) => [k, 0n])),
        total: 0n,
      };
      rows.set(c.ledgerId, row);
    }
    const amount = c.net * sign(c.nature);
    row.byBranch[c.branchKey] = (row.byBranch[c.branchKey] ?? 0n) + amount;
    row.total += amount;
  }
  return [...rows.values()].sort((a, b) => a.code.localeCompare(b.code));
}

/** The sum of every row, per column and overall. */
export function columnTotals(
  rows: readonly ColumnRow[],
  columns: readonly string[],
) {
  const byBranch: Record<string, bigint> = Object.fromEntries(
    columns.map((k) => [k, 0n]),
  );
  let total = 0n;
  for (const r of rows) {
    for (const k of columns) byBranch[k] += r.byBranch[k] ?? 0n;
    total += r.total;
  }
  return { byBranch, total };
}

/** Income and expense per branch: income counts credit minus debit, expense debit minus credit. */
export function profitLossByBranch(
  cells: readonly LedgerNet[],
  columns: readonly string[],
) {
  const own = cells.filter(
    (c) => c.nature === 'income' || c.nature === 'expense',
  );
  const rows = pivot(own, columns, (n) => (n === 'income' ? -1n : 1n));
  const income = rows.filter((r) => r.nature === 'income');
  const expense = rows.filter((r) => r.nature === 'expense');
  const inc = columnTotals(income, columns);
  const exp = columnTotals(expense, columns);
  const profit: Record<string, bigint> = {};
  for (const k of columns) profit[k] = inc.byBranch[k] - exp.byBranch[k];
  return {
    income,
    expense,
    incomeTotals: inc,
    expenseTotals: exp,
    profit: { byBranch: profit, total: inc.total - exp.total },
  };
}

/** Closing balance per ledger per branch (debit positive). Every column's total is 0 when the books balance. */
export function trialBalanceByBranch(
  cells: readonly LedgerNet[],
  columns: readonly string[],
) {
  const rows = pivot(cells, columns);
  const totals = columnTotals(rows, columns);
  return {
    rows,
    totals,
    balanced:
      totals.total === 0n && columns.every((k) => totals.byBranch[k] === 0n),
  };
}

/**
 * Assets against liabilities and equity per branch, at a date. Income less expense that no closing journal has
 * moved yet is shown as profit to date, so each column balances on its own.
 */
export function balanceSheetByBranch(
  cells: readonly LedgerNet[],
  columns: readonly string[],
) {
  const of = (nature: string, sign: 1n | -1n) =>
    pivot(
      cells.filter((c) => c.nature === nature),
      columns,
      () => sign,
    );
  const assets = of('asset', 1n);
  const liabilities = of('liability', -1n);
  const equity = of('equity', -1n);
  const assetTotals = columnTotals(assets, columns);
  const liabilityTotals = columnTotals(liabilities, columns);
  const equityTotals = columnTotals(equity, columns);
  const { profit } = profitLossByBranch(cells, columns);
  const balances = (k: string) =>
    assetTotals.byBranch[k] ===
    liabilityTotals.byBranch[k] + equityTotals.byBranch[k] + profit.byBranch[k];
  return {
    assets,
    liabilities,
    equity,
    assetTotals,
    liabilityTotals,
    equityTotals,
    profit,
    balanced: columns.every(balances),
  };
}
