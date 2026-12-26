import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "../api";

export type BudgetStatus = "draft" | "submitted" | "approved" | "superseded";
export type Budget = {
  id: string;
  name: string;
  fiscalYearStart: string;
  version: number;
  status: BudgetStatus;
};
export type BudgetLine = {
  ledgerId: string;
  periodStart: string;
  periodEnd: string;
  amountMinor: string;
  costCentreId?: string | null;
  branchId?: string | null;
};
export type BudgetInput = {
  name: string;
  fiscalYearStart: string;
  alertPercent?: number;
  lines: BudgetLine[];
};
export type VarianceRow = {
  ledgerId: string;
  ledgerName: string;
  periodStart: string;
  periodEnd: string;
  budgetMinor: string;
  actualMinor: string;
  varianceMinor: string;
  utilisationBp: number | null;
  costCentreId: string | null;
  branchId: string | null;
  overspent: boolean;
};

const BASE = "/accounting/budgets";

export const listBudgets = (q: { limit: number; offset: number }) =>
  apiFetch<ListResult<Budget>>(`${BASE}${buildQueryString(q)}`);
export const getBudget = (id: string) =>
  apiFetch<Budget & { isMine: boolean; lines: BudgetLine[] }>(`${BASE}/${id}`);
export const budgetVariance = (id: string) =>
  apiFetch<{ rows: VarianceRow[] }>(`${BASE}/${id}/variance`);
export const saveBudget = (id: string | null, body: BudgetInput) =>
  apiFetch<Budget>(id ? `${BASE}/${id}` : BASE, {
    method: id ? "PUT" : "POST",
    body,
  });
export const budgetAction = (
  id: string,
  action: "submit" | "approve" | "reject" | "revise",
) => apiFetch<Budget>(`${BASE}/${id}/${action}`, { method: "POST" });

export type CostTemplate = {
  id: string;
  name: string;
  shares: Array<{ costCentreId: string; bp: number }>;
};
const TEMPLATES = "/accounting/cost-templates";
export const listCostTemplates = () => apiFetch<CostTemplate[]>(TEMPLATES);
export const addCostTemplate = (body: Omit<CostTemplate, "id">) =>
  apiFetch<CostTemplate>(TEMPLATES, { method: "POST", body });
export const splitByTemplate = (id: string, amountMinor: string) =>
  apiFetch<Array<{ costCentreId: string; minor: string }>>(
    `${TEMPLATES}/${id}/split`,
    { method: "POST", body: { amountMinor } },
  );
export const removeCostTemplate = (id: string) =>
  apiFetch(`${TEMPLATES}/${id}`, { method: "DELETE" });
