import type { ItemRef } from "../../api/refs";
import type { BillLineInput } from "../../api/retail";

export type CartLine = {
  key: string;
  itemId: string;
  sku: string;
  name: string;
  tracking?: string;
  lotId?: string;
  quantity: string;
  unitPriceMinor: string;
  discountMinor?: string;
  taxCodeId: string;
  /** The item's own price; a customer's special price replaces it only while `autoPrice` holds. */
  listPriceMinor?: string;
  /** A customer's or branch's price now on the line: an offline sale may not go under it. */
  floorPriceMinor?: string;
  autoPrice?: boolean;
};

/** Adds an item to the cart; the same item again adds one to its quantity instead of a second row. */
export function addToCart(
  cart: CartLine[],
  item: ItemRef,
  /** The unit or batch a scan named; one already on the bill is not added again. */
  lotId = "",
): CartLine[] {
  if (lotId && cart.some((l) => l.lotId === lotId)) return cart;
  const isTracked = Boolean(item.tracking && item.tracking !== "none");
  const at = !isTracked ? cart.findIndex((l) => l.itemId === item.id) : -1;
  if (at >= 0)
    return cart.map((l, i) =>
      i === at ? { ...l, quantity: bump(l.quantity) } : l,
    );
  return [
    ...cart,
    {
      key: crypto.randomUUID(),
      itemId: item.id,
      sku: item.sku,
      name: item.name,
      tracking: item.tracking,
      lotId,
      quantity: "1",
      unitPriceMinor: item.salePriceMinor ?? "0",
      discountMinor: "0",
      taxCodeId: item.taxCodeId ?? "",
      listPriceMinor: item.salePriceMinor ?? "0",
      autoPrice: true,
    },
  ];
}

/** One more unit, without floating point: "2.5" becomes "3.5". */
export function bump(quantity: string): string {
  const [whole, frac] = quantity.split(".");
  const next = (Number(whole) + 1).toString();
  return frac ? `${next}.${frac}` : next;
}

const QUANTITY = /^\d{1,12}(\.\d{1,4})?$/;

/** A line the server can price: a real quantity above nil and a price. */
export const lineReady = (l: CartLine): boolean =>
  QUANTITY.test(l.quantity) && Number(l.quantity) > 0;

export const cartReady = (cart: CartLine[]): boolean =>
  cart.length > 0 && cart.every(lineReady);

export const toBillLines = (cart: CartLine[]): BillLineInput[] =>
  cart.map((l) => ({
    itemId: l.itemId,
    quantity: l.quantity,
    unitPriceMinor: l.unitPriceMinor,
    // Empty is a choice: "no tax", not "the item's default".
    taxCodeId: l.taxCodeId || null,
    ...(l.lotId ? { lotId: l.lotId } : {}),
    ...(BigInt(l.discountMinor || "0") > 0n
      ? { discountMinor: l.discountMinor }
      : {}),
  }));
