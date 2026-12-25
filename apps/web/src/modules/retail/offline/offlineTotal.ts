import type { BillPreview } from "../api/retail";
import type { CartLine } from "../components/counter/cart";

const WHOLE = /^[1-9]\d{0,8}$/;

/**
 * The total of a sale the server cannot be asked about. Only where no arithmetic of its own is needed:
 * whole quantities and prices that already include any tax. Otherwise null, and the sale has to wait.
 */
export function offlinePreview(
  cart: CartLine[],
  inclusive: boolean,
  billDiscountMinor: string,
  currency: string,
): (BillPreview & { offline: true }) | null {
  const simple = cart.every(
    (l) =>
      WHOLE.test(l.quantity) &&
      (!l.tracking || l.tracking === "none") &&
      (inclusive || !l.taxCodeId) &&
      // Nothing off the price: a discount limit cannot be checked without the server.
      BigInt(l.discountMinor || "0") === 0n &&
      BigInt(l.unitPriceMinor) >=
        BigInt(l.floorPriceMinor ?? l.listPriceMinor ?? l.unitPriceMinor),
  );
  if (!simple || cart.length === 0 || !currency) return null;
  if (BigInt(billDiscountMinor || "0") !== 0n) return null;
  const amounts = cart.map(
    (l) => BigInt(l.quantity) * BigInt(l.unitPriceMinor),
  );
  const total = amounts.reduce((a, b) => a + b, 0n);
  if (total <= 0n) return null;
  return {
    offline: true,
    currency,
    subtotalMinor: total.toString(),
    taxMinor: "0",
    totalMinor: total.toString(),
    lines: amounts.map((a, i) => ({
      lineNo: i + 1,
      amountMinor: a.toString(),
      netMinor: a.toString(),
    })),
  };
}
