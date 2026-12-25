import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  SalesDocumentKind,
  SalesDocumentStatus,
  SalesFrequency,
} from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";
import type { BillLineInput } from "../../retail";

type Page<T> = { rows: T[]; total: number; limit: number; offset: number };
export type StoredLine = BillLineInput & { item: string; sku: string };
export type SalesDocument = {
  id: string;
  kind: SalesDocumentKind;
  number: string;
  documentDate: string;
  validUntil: string | null;
  partyId: string | null;
  branchId: string | null;
  currency: string;
  totalMinor: string;
  billDiscountMinor: string;
  priceInclusive: boolean;
  notes: string | null;
  status: SalesDocumentStatus;
  lines: StoredLine[];
  approval: "needed" | "pending" | "approved" | "rejected" | null;
  approvalRequestId: string | null;
};
export type DocumentBody = {
  documentDate: string;
  validUntil?: string;
  partyId?: string;
  branchId?: string;
  priceInclusive: boolean;
  billDiscountMinor?: string;
  notes?: string;
  lines: BillLineInput[];
};
export type ConvertBody = {
  to: string;
  date: string;
  warehouseId?: string;
  payments?: Array<{ modeId: string; amountMinor: string }>;
  lots?: Array<{ lineNo: number; lotId: string }>;
  supplierBillNo?: string;
};
export type Schedule = {
  id: string;
  name: string;
  partyId: string;
  frequency: SalesFrequency;
  nextDate: string;
  endDate: string | null;
  runs: number;
  isActive: boolean;
  lastError: string | null;
};
export type ScheduleBody = {
  name: string;
  partyId: string;
  branchId?: string;
  frequency: SalesFrequency;
  startDate: string;
  endDate?: string;
  priceInclusive: boolean;
  lines: BillLineInput[];
};
export type SalesSettings = {
  documentTerms: string | null;
  quotationPrefix: string;
  proformaPrefix: string;
  salesOrderPrefix: string;
  deliveryChallanPrefix: string;
  purchaseOrderPrefix: string;
  codePadding: number;
};

export const listDocuments = (kind: SalesDocumentKind, q: ServerTableQuery) => {
  const query = buildQueryString(q);
  const join = query ? "&" : "?";
  return apiFetch<Page<SalesDocument>>(
    `/sales/documents${query}${join}kind=${kind}`,
  );
};
export const createDocument = (
  body: DocumentBody & { kind: SalesDocumentKind },
) => apiFetch<SalesDocument>("/sales/documents", { method: "POST", body });
export const updateDocument = (id: string, body: DocumentBody) =>
  apiFetch<SalesDocument>(`/sales/documents/${id}`, { method: "PUT", body });
export const cancelDocument = (id: string) =>
  apiFetch(`/sales/documents/${id}/cancel`, { method: "POST" });
export const convertDocument = (id: string, body: ConvertBody) =>
  apiFetch<{ number: string }>(`/sales/documents/${id}/convert`, {
    method: "POST",
    body,
  });
export const emailDocument = (id: string, to: string) =>
  apiFetch(`/sales/documents/${id}/email`, { method: "POST", body: { to } });
export const submitDocument = (id: string) =>
  apiFetch(`/sales/documents/${id}/submit`, { method: "POST" });
export const decideDocument = (
  requestId: string,
  decision: "approve" | "reject",
) =>
  apiFetch(`/approvals/requests/${requestId}/${decision}`, {
    method: "POST",
    body: {},
  });
export const listSchedules = () => apiFetch<Schedule[]>("/sales/recurring");
export const addSchedule = (body: ScheduleBody) =>
  apiFetch<Schedule>("/sales/recurring", { method: "POST", body });
export const setScheduleActive = (id: string, isActive: boolean) =>
  apiFetch(`/sales/recurring/${id}`, { method: "PATCH", body: { isActive } });
export const getSalesSettings = () =>
  apiFetch<SalesSettings>("/sales/settings");
export const saveSalesSettings = (body: Partial<SalesSettings>) =>
  apiFetch<SalesSettings>("/sales/settings", { method: "PUT", body });
