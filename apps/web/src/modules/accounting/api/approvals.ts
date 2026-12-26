import { apiFetch } from "../../../core/api-client";

export type PendingItem = {
  type: "voucher-draft" | "draft-approval" | "period-lock";
  id: string;
  requestId: string;
  kind: string;
  date: string | null;
  totalMinor: string | null;
  currency: string | null;
  mine: boolean;
  canDecide: boolean;
  history: { action: string; note: string | null; createdAt: string }[];
};

export const pendingApprovals = () =>
  apiFetch<PendingItem[]>("/accounting/approvals");
export const decideLock = (id: string, decision: "approve" | "reject") =>
  apiFetch(`/accounting/periods/requests/${id}/${decision}`, {
    method: "POST",
    body: {},
  });

export type Defaults = {
  salesLedgerId: string | null;
  purchaseLedgerId: string | null;
  cashLedgerId: string | null;
  bankLedgerId: string | null;
  badDebtLedgerId: string | null;
  cashDifferenceLedgerId: string | null;
  branchId: string | null;
  blockNegativeCash: boolean;
  print: { title: string | null; footer: string | null; terms: string | null };
};
export const getDefaults = () =>
  apiFetch<Defaults>("/accounting/settings/defaults");
export const getCashLedgers = () =>
  apiFetch<{ id: string; name: string }[]>("/accounting/settings/cash-ledgers");
export const saveDefaults = (body: object) =>
  apiFetch<Defaults>("/accounting/settings/defaults", { method: "PUT", body });
export const savePrint = (body: object) =>
  apiFetch<Defaults>("/accounting/settings/print", { method: "PUT", body });
