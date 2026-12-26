import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../core/api-client";
import type { ListResult } from "./payroll";

export type Claim = {
  id: string;
  kind: "reimbursement" | "advance";
  amountMinor: string;
  currency: string;
  reason: string;
  instalments: number;
  status: "pending" | "approved" | "rejected" | "withdrawn" | "paid";
  documentId: string | null;
  createdAt: string;
};
export type ClaimRow = Claim & { employeeName: string };
export type Category = {
  maxClaimMinor: string | null;
  monthlyLimitMinor: string | null;
  limitCurrency: string | null;
  id: string;
  name: string;
  expenseLedgerId: string;
  isActive: boolean;
};
export type Waiting = { id: string; subjectId: string; title: string };

export const myClaims = () =>
  apiFetch<{
    categories: Array<{ id: string; name: string }>;
    maxInstalments: number;
    rows: Claim[];
  }>("/payroll/me/claims");
export const addClaim = (fields: Record<string, string>, file: File | null) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v);
  if (file) form.append("file", file);
  return apiFetch("/payroll/me/claims", { method: "POST", body: form });
};
export const withdrawClaim = (id: string) =>
  apiFetch(`/payroll/me/claims/${id}/withdraw`, { method: "POST" });
export const claimReceipt = (id: string) =>
  apiDownload(`/payroll/claims/${id}/receipt`);
export const claimPage = (q: ServerTableQuery) =>
  apiFetch<ListResult<ClaimRow>>(
    `/payroll/claims${buildQueryString({ ...q })}`,
  );
export const payClaim = (id: string, body: object) =>
  apiFetch(`/payroll/claims/${id}/pay`, { method: "POST", body });
export const categories = () =>
  apiFetch<Category[]>("/payroll/claim-categories");
export const addCategory = (body: object) =>
  apiFetch("/payroll/claim-categories", { method: "POST", body });
export const waitingClaims = () =>
  apiFetch<{ rows: Waiting[] }>(
    "/approvals/inbox?subject=payroll.claim&limit=100",
  );
export const decideClaim = (id: string, decision: "approve" | "reject") =>
  apiFetch(`/approvals/requests/${id}/${decision}`, {
    method: "POST",
    body: {},
  });

export type BonusRow = {
  employeeId: string;
  employeeName: string;
  currency: string;
  months: number;
  earnedMinor: string;
  paidMinor: string;
  payableMinor: string;
};
export const bonusPreview = (year: number) =>
  apiFetch<BonusRow[]>(`/payroll/bonus?year=${year}`);
export type BonusPaid = {
  id: string;
  employeeName: string;
  currency: string;
  amountMinor: string;
  month: string;
  approvedOn: string | null;
};
export const bonusRegister = (year: number) =>
  apiFetch<{ dueOn: string | null; rows: BonusPaid[] }>(
    `/payroll/bonus/register?year=${year}`,
  );
export const payBonus = (body: object) =>
  apiFetch<{ created: number }>("/payroll/bonus", { method: "POST", body });

export type CommissionRow = {
  employeeId: string;
  employeeName: string;
  currency: string;
  documents: number;
  baseMinor: string;
  amountMinor: string;
};
export const commissionPreview = (upTo: string) =>
  apiFetch<CommissionRow[]>(`/payroll/commission?upTo=${upTo}`);
export const payCommission = (body: object) =>
  apiFetch<{ created: number }>("/payroll/commission", {
    method: "POST",
    body,
  });
export const setCommissionRate = (body: object) =>
  apiFetch("/payroll/rules", { method: "POST", body });

export type WeeklyPayRow = {
  id: string;
  employeeId: string;
  paymentBatchId: string | null;
  paidLedgerId: string | null;
  employeeName: string;
  fromDate: string;
  toDate: string;
  days: string;
  earnedMinor: string;
  amountMinor: string;
  currency: string;
  status: "prepared" | "paid" | "reversed";
};
type Skipped = { employeeId: string; reason: string };
export const weeklyPay = (weekStart: string) =>
  apiFetch<WeeklyPayRow[]>(`/payroll/weekly?weekStart=${weekStart}`);
export const prepareWeek = (weekStart: string) =>
  apiFetch<{ rows: WeeklyPayRow[]; skipped: Skipped[] }>("/payroll/weekly", {
    method: "POST",
    body: { weekStart },
  });
export const reverseWeekly = (id: string, reason: string) =>
  apiFetch(`/payroll/weekly/${id}/reverse`, {
    method: "POST",
    body: { reason },
  });
export const wageSlip = (id: string) =>
  apiDownload(`/payroll/weekly/${id}/pdf`);

export const payWeek = (body: {
  weekStart: string;
  ledgerId: string;
  rowIds?: string[];
}) =>
  apiFetch<{ paid: number; skipped: Skipped[] }>("/payroll/weekly/pay", {
    method: "POST",
    body,
  });

export const saveCategoryLimits = (id: string, body: object) =>
  apiFetch(`/payroll/claim-categories/${id}`, { method: "PATCH", body });
export type ClaimReportRow = {
  category: string;
  status: string;
  currency: string;
  claims: number;
  totalMinor: string;
};
export const claimReport = (from: string, to: string) =>
  apiFetch<ClaimReportRow[]>(`/payroll/claim-report?from=${from}&to=${to}`);
