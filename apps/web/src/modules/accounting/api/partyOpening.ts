import { apiFetch } from "../../../core/api-client";

export type OpeningInput = {
  date: string;
  side: "receivable" | "payable";
  balance: "owed" | "advance";
  amountMinor: string;
  billNo?: string;
  dueDate?: string;
  branchId?: string;
  idempotencyKey: string;
};

export const postPartyOpening = (id: string, body: OpeningInput) =>
  apiFetch<{ number: string }>(`/accounting/parties/${id}/opening-balance`, {
    method: "POST",
    body,
  });
