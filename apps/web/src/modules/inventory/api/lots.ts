import { buildQueryString } from "@boilerplate/ui-common";
import type { LotFieldKind } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type LotRow = {
  id: string;
  itemId: string;
  sku: string;
  itemName: string;
  tracking: string;
  lotNo: string;
  mfgDate: string | null;
  expiryDate: string | null;
  purchasePriceMinor: string | null;
  salePriceMinor: string | null;
  qtyOnHand: string;
  scale: number;
  unit: string;
  notes: string | null;
  attributes: Record<string, string>;
};

export type AvailableLot = {
  id: string;
  lotNo: string;
  expiryDate: string | null;
  qtyOnHand: string;
  salePriceMinor: string | null;
};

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

export const availableLots = (itemId: string, warehouseId: string) =>
  apiFetch<AvailableLot[]>(
    `/inventory/lots/available${buildQueryString({ itemId, warehouseId })}`,
  );

export const updateLot = (
  id: string,
  body: {
    mfgDate?: string | null;
    expiryDate?: string | null;
    salePriceMinor?: string | null;
    notes?: string | null;
  },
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
