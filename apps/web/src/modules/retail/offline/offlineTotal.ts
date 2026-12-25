import { offlineSaleAmounts } from "@boilerplate/contracts";
import type { BillPreview } from "../api/retail";
import type { CartLine } from "../components/counter/cart";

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
  if (!currency || BigInt(billDiscountMinor || "0") !== 0n) return null;
  const sale = offlineSaleAmounts(cart, inclusive);
  if (!sale) return null;
  const { amounts, total } = sale;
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
