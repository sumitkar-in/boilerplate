import type { BudgetLine } from "../../api/budgets";

export type Spread = "annual" | "quarterly" | "monthly";
const STEP: Record<Spread, number> = { annual: 12, quarterly: 3, monthly: 1 };

const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** A year's amount cut into periods; the remainder goes to the first ones so the total is exact. */
export function spread(
  ledgerId: string,
  yearStart: string,
  annualMinor: string,
  how: Spread,
  dims: { costCentreId?: string; branchId?: string } = {},
): BudgetLine[] {
  const [y, m, d] = yearStart.split("-").map(Number);
  const step = STEP[how];
  const count = BigInt(12 / step);
  const total = BigInt(annualMinor);
  return Array.from({ length: Number(count) }, (_, i) => ({
    ledgerId,
    ...dims,
    periodStart: iso(y, m - 1 + step * i, d),
    periodEnd: iso(y, m - 1 + step * (i + 1), d - 1),
    amountMinor: (
      total / count +
      (BigInt(i) < total % count ? 1n : 0n)
    ).toString(),
  }));
}
