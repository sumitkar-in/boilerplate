import { buildQueryString } from "@boilerplate/ui-common";
import type { ItemTracking, LotFieldKind } from "@boilerplate/contracts";
import { apiFetch } from "./api-client";

export type { ItemTracking, LotFieldKind };

/** A lot being received, as typed: quantity and the details kept with the lot. */
export type LotRow = {
  key: string;
  lotNo: string;
  quantity: string;
  expiryDate: string;
  attributes: Record<string, string>;
};

export const blankLot = (quantity = ""): LotRow => ({
  key: crypto.randomUUID(),
  lotNo: "",
  quantity,
  expiryDate: "",
  attributes: {},
});

/** The lot as the API takes it (lines of a stock document or a goods received note). */
export const lotBody = (r: LotRow) => ({
  lotNo: r.lotNo.trim(),
  expiryDate: r.expiryDate || undefined,
  attributes: Object.fromEntries(
    Object.entries(r.attributes).filter(([, v]) => v.trim() !== ""),
  ),
});

export type LotField = {
  id: string;
  code: string;
  label: string;
  kind: LotFieldKind;
  isActive: boolean;
};

export type AvailableLot = {
  lotId: string;
  lotNo: string;
  expiryDate: string | null;
  daysToExpiry: number | null;
  expired: boolean;
  quantity: string;
  salePriceMinor: string | null;
  attributes: Record<string, string | number>;
};

export const getLotFields = () =>
  apiFetch<LotField[]>("/inventory/lots/fields");

/** Lots with stock at a warehouse, the earliest expiry first. */
export const getAvailableLots = (itemId: string, warehouseId: string) =>
  apiFetch<AvailableLot[]>(
    `/inventory/lots/available${buildQueryString({ itemId, warehouseId })}`,
  );

/** One serial or IMEI number is one unit; a batch holds many. */
export const isSingleUnit = (tracking: ItemTracking) =>
  tracking === "serial" || tracking === "imei";
