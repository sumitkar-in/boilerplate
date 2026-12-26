import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "../api";

export type BatchStatus =
  "submitted" | "approved" | "exported" | "paid" | "cancelled";
export type PaymentBatch = {
  id: string;
  plannedDate: string;
  currency: string;
  status: BatchStatus;
  totalMinor: string;
};
export type BatchLine = {
  id: string;
  billNo: string;
  partyName: string;
  amountMinor: string;
  status: "pending" | "paid" | "failed";
};
export type BatchDetail = PaymentBatch & {
  isMine: boolean;
  lines: BatchLine[];
};

const BASE = "/accounting/payment-batches";

export const listBatches = (p: {
  limit: number;
  offset: number;
  filters?: string;
}) => apiFetch<ListResult<PaymentBatch>>(`${BASE}${buildQueryString(p)}`);
export const getBatch = (id: string) => apiFetch<BatchDetail>(`${BASE}/${id}`);
export const createBatch = (body: {
  plannedDate: string;
  moneyLedgerId: string;
  lines: Array<{ billId: string; amountMinor: string }>;
}) => apiFetch<PaymentBatch>(BASE, { method: "POST", body });
export const batchAction = (id: string, action: "approve" | "cancel") =>
  apiFetch<PaymentBatch>(`${BASE}/${id}/${action}`, { method: "POST" });
export const batchFile = (id: string) =>
  apiFetch<{ fileName: string; content: string }>(`${BASE}/${id}/file`, {
    method: "POST",
  });
export const confirmBatch = (
  id: string,
  body: { paidOn: string; failedLineIds: string[] },
) => apiFetch<PaymentBatch>(`${BASE}/${id}/confirm`, { method: "POST", body });
