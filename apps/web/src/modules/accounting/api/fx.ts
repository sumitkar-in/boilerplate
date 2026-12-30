import { apiFetch } from "../../../core/api-client";

export type FxBill = {
  billId: string;
  billNo: string;
  billDate: string;
  dueDate: string;
  direction: "receivable" | "payable";
  partyName: string;
  voucherId: string;
  currency: string;
  rate: string;
  foreignMinor: string;
  baseMinor: string;
  baseCurrency: string;
  foreignOutstanding: string;
  baseOutstanding: string;
  reversed: boolean;
};

export type FxInvoiceBody = {
  kind: "sales" | "purchase";
  partyId: string;
  date: string;
  currency: string;
  rate: string;
  billNo?: string;
  dueDate?: string;
  branchId?: string;
  reverseCharge?: boolean;
  items: Array<{
    ledgerId: string;
    foreignMinor: string;
    taxCodeId?: string;
    hsnCode?: string;
    unitCode?: string;
    quantity?: string;
  }>;
};

export type FxSettleBody = {
  date: string;
  rate: string;
  ledgerId: string;
  foreignMinor: string;
};

export const listFxBills = (p: { limit: number; offset: number }) =>
  apiFetch<{ rows: FxBill[]; total: number; limit: number; offset: number }>(
    `/accounting/fx/bills?limit=${p.limit}&offset=${p.offset}`,
  );

const send = <T>(path: string, body: object) =>
  apiFetch<T>(path, { method: "POST", body });

export const createFxInvoice = (
  body: FxInvoiceBody & { idempotencyKey: string },
) => send<{ id: string; number: string }>("/accounting/fx/invoices", body);

export const settleFxBill = (
  billId: string,
  body: FxSettleBody & { idempotencyKey: string },
) =>
  send<{ voucherId: string }>(`/accounting/fx/bills/${billId}/settle`, body);

export type Revaluation = {
  asOf: string;
  currency: string;
  rows: Array<{
    currency: string;
    direction: "receivable" | "payable";
    foreignMinor: string;
    carriedMinor: string;
    valueMinor: string;
    gainMinor: string;
  }>;
  bookedMinor: string;
  adjustmentMinor: string;
};
export type RevaluationBody = {
  asOf: string;
  rates: Array<{ currency: string; rate: string }>;
};
export const previewRevaluation = (body: RevaluationBody) =>
  send<Revaluation>("/accounting/fx/revaluation/preview", body);
export const bookRevaluation = (
  body: RevaluationBody & { idempotencyKey: string },
) => send<{ number: string | null }>("/accounting/fx/revaluation", body);
