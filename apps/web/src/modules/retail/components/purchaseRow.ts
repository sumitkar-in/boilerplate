import type { ItemRef } from "../api/refs";
import type { PurchaseBody } from "../api/retail";

export type PurchaseRow = {
  key: string;
  itemId: string;
  sku: string;
  name: string;
  quantity: string;
  unitCostMinor: string;
  discountMinor: string;
  taxCodeId: string;
};

export const rowFor = (item: ItemRef): PurchaseRow => ({
  key: crypto.randomUUID(),
  itemId: item.id,
  sku: item.sku,
  name: item.name,
  quantity: "1",
  unitCostMinor: item.purchasePriceMinor ?? "0",
  discountMinor: "0",
  taxCodeId: item.taxCodeId ?? "",
});

export const rowsReady = (rows: PurchaseRow[]) =>
  rows.length > 0 && rows.every((r) => Number(r.quantity) > 0);

export const toPurchaseLines = (rows: PurchaseRow[]): PurchaseBody["lines"] =>
  rows.map((r) => ({
    itemId: r.itemId,
    quantity: r.quantity,
    unitCostMinor: r.unitCostMinor || "0",
    taxCodeId: r.taxCodeId || undefined,
    ...(BigInt(r.discountMinor || "0") > 0n
      ? { discountMinor: r.discountMinor }
      : {}),
  }));
