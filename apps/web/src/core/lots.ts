import { buildQueryString } from "@boilerplate/ui-common";
import type { ItemTracking, LotFieldKind } from "@boilerplate/contracts";
import { apiFetch } from "./api-client";

export type { ItemTracking, LotFieldKind };

/** A lot being received, as typed: quantity and the details kept with the lot. */
export type LotRow = {
  key: string;
  lotNo: string;
  /** Second IMEI of a dual SIM phone. */
  imei2: string;
  quantity: string;
  expiryDate: string;
  attributes: Record<string, string>;
};

export const blankLot = (quantity = ""): LotRow => ({
  key: crypto.randomUUID(),
  lotNo: "",
  imei2: "",
  quantity,
  expiryDate: "",
  attributes: {},
});

/** The lot as the API takes it (lines of a stock document or a goods received note). */
export const lotBody = (r: LotRow) => ({
  lotNo: r.lotNo.trim(),
  imei2: r.imei2.trim() || undefined,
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
  imei2: string | null;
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

/** Scanned or pasted units, one to a line; a second IMEI follows the first after a comma. */
export const parseUnits = (text: string) =>
  text
    .split("\n")
    .map((line) => line.split(",").map((part) => part.trim()))
    .filter(([first]) => first)
    .map(([lotNo, imei2 = ""]) => ({ lotNo, imei2 }));

/** The sum of the chosen quantities, as text the API takes. */
export const chosenTotal = (value: Record<string, string>) =>
  String(
    Math.round(
      Object.values(value).reduce((s, q) => s + (Number(q) || 0), 0) * 10_000,
    ) / 10_000,
  );
