import { listQuery } from "./listQuery";
import { type ServerTableQuery } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { BillPreviewBody, Page, PaymentInput, Totals } from "./retail";

export type ReturnKind = "sales" | "purchase";

export type ReturnSource = {
  id: string;
  number: string;
  date: string;
  currency: string;
  /** Sales: whether a customer account can take the credit, and the cash that can still go back. */
  hasParty?: boolean;
  refundableMinor?: string;
  /** Purchase: where the goods were last received. */
  warehouseId?: string | null;
  lines: Array<{
    lineNo: number;
    itemId: string;
    sku: string;
    item: string;
    tracking?: string;
    quantity: string;
    returnableQuantity: string;
  }>;
};
export type ReturnLineInput = {
  lineNo: number;
  quantity: string;
  lotId?: string;
};
export type ReturnBody = {
  returnDate: string;
  reason: string;
  idempotencyKey: string;
  lines: ReturnLineInput[];
  refunds?: PaymentInput[];
  warehouseId?: string;
};
export type ReturnDocument = {
  branchId?: string | null;
  id: string;
  number: string;
  sourceNumber: string;
  returnDate: string;
  reason: string;
  currency: string;
  taxMinor: string;
  totalMinor: string;
};

const base = (kind: ReturnKind) => `/retail/${kind}-returns`;

export const listReturns =
  (kind: ReturnKind) => (q: ServerTableQuery, branchId?: string) =>
    apiFetch<Page<ReturnDocument>>(`${base(kind)}${listQuery(q, branchId)}`);
export const returnSource = (kind: ReturnKind, id: string) =>
  apiFetch<ReturnSource>(`${base(kind)}/source/${id}`);
export const previewReturn = (
  kind: ReturnKind,
  id: string,
  lines: ReturnLineInput[],
) =>
  apiFetch<Totals>(`${base(kind)}/source/${id}/preview`, {
    method: "POST",
    body: { lines },
  });
export const createReturn = (kind: ReturnKind, id: string, body: ReturnBody) =>
  apiFetch<ReturnDocument>(`${base(kind)}/source/${id}`, {
    method: "POST",
    body,
  });

export type ExchangeBody = ReturnBody & {
  bill: BillPreviewBody;
  payments?: PaymentInput[];
};
export const createExchange = (id: string, body: ExchangeBody) =>
  apiFetch<{ returnNumber: string; billId: string; billNumber: string }>(
    `${base("sales")}/source/${id}/exchange`,
    { method: "POST", body },
  );
