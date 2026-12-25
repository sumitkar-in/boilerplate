import { apiFetch } from "../../../core/api-client";

export type BranchKind = "profit-loss" | "trial-balance" | "balance-sheet";
export type BranchColumn = { key: string; code: string; name: string };
type Totals = { byBranch: Record<string, string>; totalMinor: string };
export type BranchRow = Totals & {
  ledgerId: string;
  code: string;
  name: string;
};
export type BranchReport = {
  currency: string | null;
  branches: BranchColumn[];
  income?: BranchRow[];
  incomeTotals?: Totals;
  expense?: BranchRow[];
  expenseTotals?: Totals;
  rows?: BranchRow[];
  totals?: Totals;
  assets?: BranchRow[];
  assetTotals?: Totals;
  liabilities?: BranchRow[];
  liabilityTotals?: Totals;
  equity?: BranchRow[];
  equityTotals?: Totals;
  profit?: Totals;
};

export type ColumnsBy = "branch" | "company";

export const branchReport = (
  kind: BranchKind,
  from: string,
  to: string,
  by: ColumnsBy = "branch",
) => {
  const query = new URLSearchParams({ by });
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  return apiFetch<BranchReport>(
    `/accounting/reports/by-branch/${kind}?${query}`,
  );
};

/** The report as titled blocks of rows, each with its total line. */
export function sectionsOf(r: BranchReport) {
  const all = [
    ["income", r.income, r.incomeTotals],
    ["expense", r.expense, r.expenseTotals],
    ["assets", r.assets, r.assetTotals],
    ["liabilities", r.liabilities, r.liabilityTotals],
    ["equity", r.equity, r.equityTotals],
    ["ledgers", r.rows, r.totals],
    ["profit", r.profit ? [] : undefined, r.profit],
  ] as const;
  return all.flatMap(([title, rows, totals]) =>
    rows && totals ? [{ title, rows, totals }] : [],
  );
}
