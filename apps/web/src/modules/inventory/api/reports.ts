import { buildQueryString } from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type ValuationRow = {
  itemId: string;
  sku: string;
  item: string;
  warehouseId: string;
  warehouse: string;
  currency: string;
  unit: string;
  quantity: string;
  valueMinor: string;
};

export type ReorderRow = {
  itemId: string;
  sku: string;
  item: string;
  unit: string;
  quantityOnHand: string;
  reorderLevel: string;
  reorderQuantity: string | null;
};

export type InTransitRow = {
  itemId: string;
  sku: string;
  item: string;
  quantity: string;
  valueMinor: string;
  currency: string;
  unit: string;
};

export type TransferRegisterRow = {
  id: string;
  number: string;
  fromWarehouse: string;
  toWarehouse: string;
  status: string;
  dispatchDate: string;
  narration: string | null;
};

export function getValuation(params: { asOf?: string; warehouseId?: string }) {
  return apiFetch<{
    asOf: string;
    rows: ValuationRow[];
    total: number;
    totalValueMinor: string;
  }>(`/inventory/reports/valuation${buildQueryString(params)}`);
}

export function getReorder(params: { warehouseId?: string }) {
  return apiFetch<{ rows: ReorderRow[]; total: number }>(
    `/inventory/reports/reorder${buildQueryString(params)}`,
  );
}

export function getInTransit() {
  return apiFetch<{
    rows: InTransitRow[];
    total: number;
    totalValueMinor: string;
  }>("/inventory/reports/in-transit");
}

export function getTransferRegister(params: {
  status?: string;
  from?: string;
  to?: string;
}) {
  return apiFetch<{ rows: TransferRegisterRow[]; total: number }>(
    `/inventory/reports/transfer-register${buildQueryString(params)}`,
  );
}

export function enqueueInventoryCsvExport(
  resource: "categories" | "items" | "stock-on-hand",
  query: Record<string, unknown> = {},
) {
  return apiFetch<{ jobId: string }>("/inventory/csv/export", {
    method: "POST",
    body: { resource, query },
  });
}

export function enqueueInventoryCsvImport(
  resource: "categories" | "items" | "opening-stock",
  csv: string,
) {
  return apiFetch<{ jobId: string }>("/inventory/csv/import", {
    method: "POST",
    body: { resource, csv },
  });
}

export type InventoryCsvJob = {
  state: string;
  failedReason?: string;
  result?: {
    imported?: number;
    skipped?: number;
    errors?: Array<{ row: number; message: string }>;
  };
};
export const inventoryCsvJob = (jobId: string) =>
  apiFetch<InventoryCsvJob>(`/inventory/csv/jobs/${jobId}`);
export const inventoryCsvFile = (jobId: string) =>
  apiDownload(`/inventory/csv/jobs/${jobId}/download`);
