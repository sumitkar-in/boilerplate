import { buildQueryString } from "@boilerplate/ui-common";
import type { CashFlowClass } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";
import type { Range } from "./index";

export type StatementLedger = {
  id: string;
  code: string;
  name: string;
  amountMinor: string;
};
export type StatementGroup = {
  id: string;
  name: string;
  amountMinor: string;
  ledgers: StatementLedger[];
  children: StatementGroup[];
};
export type StatementSection = {
  totalMinor: string;
  groups: StatementGroup[];
};
export type ProfitLoss = {
  currency: string | null;
  income: StatementSection;
  expense: StatementSection;
  profitMinor: string;
};
export type BalanceSheet = {
  currency: string | null;
  assets: StatementSection;
  liabilities: StatementSection;
  equity: StatementSection;
  profitToDateMinor: string;
  equityTotalMinor: string;
  liabilitiesAndEquityMinor: string;
  balanced: boolean;
};
type Cells = { byCostCentre: Record<string, string>; totalMinor: string };
export type CostCentreRow = Cells & {
  ledgerId: string;
  code: string;
  name: string;
};
export type ByCostCentre = {
  currency: string | null;
  costCentres: Array<{ key: string; code: string; name: string }>;
  unassignedKey: string;
  income: CostCentreRow[];
  incomeTotals: Cells;
  expense: CostCentreRow[];
  expenseTotals: Cells;
  profit: Cells;
};
type FlowSection = {
  totalMinor: string;
  lines: Array<{
    id: string;
    code: string;
    name: string;
    groupName: string;
    amountMinor: string;
  }>;
};
export type CashFlow = {
  currency: string | null;
  profitMinor: string;
  operating: FlowSection;
  investing: FlowSection;
  financing: FlowSection;
  openingCashMinor: string;
  netChangeMinor: string;
  closingCashMinor: string;
  cashConfigured: boolean;
  balanced: boolean;
};
export type GroupClass = {
  groupId: string;
  name: string;
  cashFlowClass: CashFlowClass | null;
  effective: CashFlowClass;
};

const report = <T>(name: string, p: object) =>
  apiFetch<T>(
    `/accounting/reports/${name}${buildQueryString(p as Record<string, string>)}`,
  );
export const getProfitLoss = (p: Range & { costCentreId?: string }) =>
  report<ProfitLoss>("profit-loss", p);
export const getProfitLossByCostCentre = (p: Range) =>
  report<ByCostCentre>("by-cost-centre/profit-loss", p);
export const getBalanceSheet = (p: { asOf?: string; branchId?: string }) =>
  report<BalanceSheet>("balance-sheet", p);
export const getCashFlow = (p: Range) => report<CashFlow>("cash-flow", p);
export const listCashFlowClasses = () =>
  apiFetch<GroupClass[]>("/accounting/chart/cash-flow-classes");
export const setCashFlowClass = (
  groupId: string,
  cashFlowClass: CashFlowClass | null,
) =>
  apiFetch<GroupClass[]>("/accounting/chart/cash-flow-classes", {
    method: "PUT",
    body: { groupId, cashFlowClass },
  });
