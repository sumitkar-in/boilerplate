import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type PeriodFigures = {
  currency: string | null;
  incomeMinor: string;
  expenseMinor: string;
  profitMinor: string;
};
type Side = { balanceMinor: string; overdueMinor: string };
export type Dashboard = PeriodFigures & {
  from: string;
  to: string;
  grossProfitMinor: string;
  collectionsMinor: string;
  groups: Record<
    "income" | "expense",
    Array<{ name: string; amountMinor: string }>
  >;
  branches: Array<{ name: string; profitMinor: string }>;
  previous: PeriodFigures;
  months: Array<PeriodFigures & { month: string }>;
  receivables: Side;
  payables: Side;
  cashMinor: string;
  bankMinor: string;
  pendingApprovals: number;
};

export const getDashboard = (p: {
  from: string;
  to: string;
  branchId?: string;
}) =>
  apiFetch<Dashboard>(`/accounting/reports/dashboard${buildQueryString(p)}`);
