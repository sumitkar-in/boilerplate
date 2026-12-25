import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./masters";

export type StockLevel = {
  itemId: string;
  sku: string;
  item: string;
  warehouseId: string;
  warehouse: string;
  branchId: string | null;
  quantity: string;
  unit: string;
  valueMinor: string;
  currency: string;
};
export type StockDocument = {
  id: string;
  type: string;
  number: string;
  documentDate: string;
  createdAt: string;
};
export type CountSheet = {
  id: string;
  warehouseId: string;
  sheetDate: string;
  status: string;
  narration: string | null;
};
export type BranchRef = { id: string; name: string };

export const listStockOnHand = (q: ServerTableQuery, branchId?: string) =>
  apiFetch<ListResult<StockLevel> & { totalValueMinor: string }>(
    `/inventory/reports/stock-on-hand${buildQueryString({ limit: q.limit, offset: q.offset })}${branchId ? `&branchId=${encodeURIComponent(branchId)}` : ""}`,
  );
export const listStockDocuments = (q: ServerTableQuery) =>
  apiFetch<ListResult<StockDocument>>(
    `/inventory/documents${buildQueryString(q)}`,
  );
export const listCountSheets = (q: ServerTableQuery) =>
  apiFetch<ListResult<CountSheet>>(`/inventory/counts${buildQueryString(q)}`);

/** The server's largest page: the branch list is read once for the warehouse picker. */
const BRANCH_PAGE = 500;
export const listBranchRefs = () =>
  apiFetch<ListResult<BranchRef>>(
    `/org/branches${buildQueryString({ limit: BRANCH_PAGE })}`,
  ).then((p) => p.rows);

export type StockDocType =
  "opening" | "receipt" | "issue" | "consumption" | "adjustment";
export type StockDocBody = {
  documentDate: string;
  narration?: string;
  currency?: string;
  idempotencyKey: string;
  lines: Array<{
    itemId: string;
    warehouseId: string;
    quantity: string;
    unitCostMinor?: string;
    lotId?: string;
    lot?: {
      lotNo: string;
      expiryDate?: string;
      attributes: Record<string, string>;
    };
  }>;
};
const DOC_PATH: Record<StockDocType, string> = {
  opening: "opening",
  receipt: "receipts",
  issue: "issues",
  consumption: "consumptions",
  adjustment: "adjustments",
};
export const postStockDocument = (type: StockDocType, body: StockDocBody) =>
  apiFetch<StockDocument>(`/inventory/documents/${DOC_PATH[type]}`, {
    method: "POST",
    body,
  });
export const reverseStockDocument = (
  id: string,
  body: { documentDate: string; idempotencyKey: string },
) =>
  apiFetch<StockDocument>(`/inventory/documents/${id}/reverse`, {
    method: "POST",
    body,
  });

export type CountLine = {
  itemId: string;
  sku: string;
  item: string;
  unit: string;
  systemQty: string;
  countedQty: string | null;
  lots: Array<{
    lotId: string;
    lotNo: string;
    imei2: string | null;
    systemQty: string;
    countedQty: string | null;
  }>;
  variance: string | null;
};
export const createCountSheet = (body: {
  warehouseId: string;
  sheetDate: string;
  narration?: string;
}) => apiFetch<CountSheet>("/inventory/counts", { method: "POST", body });
export const getCountSheet = (id: string) =>
  apiFetch<CountSheet & { lines: CountLine[] }>(`/inventory/counts/${id}`);
export const saveCountLines = (
  id: string,
  lines: Array<{
    itemId: string;
    countedQty: string | null;
    lots?: Array<{ lotId: string; countedQty: string }>;
  }>,
) =>
  apiFetch<unknown>(`/inventory/counts/${id}/lines`, {
    method: "PUT",
    body: { lines },
  });
export const postCountSheet = (id: string) =>
  apiFetch<unknown>(`/inventory/counts/${id}/post`, { method: "POST" });
export const deleteCountSheet = (id: string) =>
  apiFetch<unknown>(`/inventory/counts/${id}`, { method: "DELETE" });

export type StockReconciliation =
  | { linked: false }
  | {
      linked: true;
      mapped: boolean;
      currency: string | null;
      stockValueMinor: string;
      ledgerBalanceMinor: string | null;
      differenceMinor: string | null;
      inSync: boolean;
    };
export const getStockReconciliation = () =>
  apiFetch<StockReconciliation>("/inventory/reports/stock-reconciliation");

export type Transfer = {
  id: string;
  number: string;
  status: "dispatched" | "partially_received" | "received";
  fromWarehouseId: string;
  toWarehouseId: string;
  dispatchDate: string;
  narration: string | null;
};
export type TransferLine = {
  itemId: string;
  sku: string;
  item: string;
  unit: string;
  sentQty: string;
  receivedQty: string;
  shortQty: string;
  inTransitQty: string;
  lots: Array<{
    lotId: string;
    lotNo: string;
    imei2: string | null;
    inTransitQty: string;
  }>;
};
export type TransferDetail = Transfer & { lines: TransferLine[] };

export const listTransfers = (q: ServerTableQuery) =>
  apiFetch<ListResult<Transfer>>(`/inventory/transfers${buildQueryString(q)}`);
export const getTransfer = (id: string) =>
  apiFetch<TransferDetail>(`/inventory/transfers/${id}`);
export const createTransfer = (body: {
  fromWarehouseId: string;
  toWarehouseId: string;
  dispatchDate: string;
  narration?: string;
  idempotencyKey: string;
  lines: Array<{
    itemId: string;
    quantity: string;
    lots?: Array<{ lotId: string; quantity: string }>;
  }>;
}) =>
  apiFetch<TransferDetail>("/inventory/transfers", { method: "POST", body });
export const receiveTransfer = (
  id: string,
  body: {
    receiptDate: string;
    reason?: string;
    idempotencyKey: string;
    lines: Array<{
      itemId: string;
      receivedQty: string;
      shortQty?: string;
      lots?: Array<{ lotId: string; receivedQty: string; shortQty?: string }>;
    }>;
  },
) =>
  apiFetch<TransferDetail>(`/inventory/transfers/${id}/receive`, {
    method: "POST",
    body,
  });
