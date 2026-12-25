import { buildQueryString } from "@boilerplate/ui-common";
import type { LotFieldKind } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type LotRow = {
  id: string;
  itemId: string;
  sku: string;
  item: string;
  tracking: string;
  unit: string;
  lotNo: string;
  imei2: string | null;
  mfgDate: string | null;
  expiryDate: string | null;
  salePriceMinor: string | null;
  quantity: string;
};

export type LotMovement = {
  documentId: string;
  number: string;
  date: string;
  narration: string | null;
  warehouse: string;
  quantity: string;
};

export const getLotHistory = (id: string) =>
  apiFetch<LotMovement[]>(`/inventory/lots/${id}/history`);

export type LotField = {
  id: string;
  code: string;
  label: string;
  kind: LotFieldKind;
  isActive: boolean;
};

export type NearExpiryRow = {
  lotId: string;
  lotNo: string;
  sku: string;
  item: string;
  warehouse: string;
  expiryDate: string | null;
  daysLeft: number;
  expired: boolean;
  quantity: string;
  valueMinor: string;
  currency: string;
  unit: string;
};

export type NearExpiryReport = {
  rows: NearExpiryRow[];
  total: number;
  totalValueMinor: string;
  currency: string | null;
  days: number;
};

export const listLots = (q: {
  search?: string;
  itemId?: string;
  expired?: boolean;
  limit: number;
  offset: number;
}) =>
  apiFetch<{ rows: LotRow[]; total: number }>(
    `/inventory/lots${buildQueryString(q)}`,
  );

export const updateLot = (
  id: string,
  body: { salePriceMinor?: string | null; imei2?: string },
) => apiFetch(`/inventory/lots/${id}`, { method: "PATCH", body });

export const listLotFields = () =>
  apiFetch<LotField[]>("/inventory/lots/fields");

export const createLotField = (body: {
  code: string;
  label: string;
  kind: LotFieldKind;
}) => apiFetch<LotField>("/inventory/lots/fields", { method: "POST", body });

export const updateLotField = (
  id: string,
  body: { label?: string; isActive?: boolean },
) =>
  apiFetch<LotField>(`/inventory/lots/fields/${id}`, { method: "PATCH", body });

export const getLotSettings = () =>
  apiFetch<{ nearExpiryDays: number }>("/inventory/lots/settings");

export const setLotSettings = (nearExpiryDays: number) =>
  apiFetch<{ nearExpiryDays: number }>("/inventory/lots/settings", {
    method: "PUT",
    body: { nearExpiryDays },
  });

export const getNearExpiry = (q: {
  warehouseId?: string;
  days?: number;
  limit: number;
  offset: number;
}) =>
  apiFetch<NearExpiryReport>(
    `/inventory/reports/near-expiry${buildQueryString(q)}`,
  );
