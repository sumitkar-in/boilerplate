import type { ItemRef } from "../../api/refs";
import type { BillLineInput } from "../../api/retail";
import type { CartLine } from "./cart";

/** Cart rows for stored lines; an item's name comes from the item list. */
export const restoreCart = (
  lines: Array<BillLineInput & { item?: string; sku?: string }>,
  items: ItemRef[],
): CartLine[] => {
  const byId = new Map(items.map((i) => [i.id, i]));
  return lines.map((l) => ({
    key: crypto.randomUUID(),
    itemId: l.itemId,
    sku: l.sku ?? byId.get(l.itemId)?.sku ?? "",
    name: l.item ?? byId.get(l.itemId)?.name ?? "",
    tracking: byId.get(l.itemId)?.tracking,
    lotId: l.lotId ?? "",
    quantity: l.quantity,
    unitPriceMinor: l.unitPriceMinor,
    discountMinor: l.discountMinor ?? "0",
    taxCodeId: l.taxCodeId ?? "",
  }));
};
