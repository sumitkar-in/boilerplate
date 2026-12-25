import { useEffect } from "react";
import { effectivePrices } from "../../api/customerExtras";
import type { CartLine } from "./cart";

/**
 * Puts the special prices of the chosen customer and branch on the lines whose price nobody typed. Held, reissued
 * and hand-priced lines are left as they are.
 */
export function useCustomerPrices(
  cart: CartLine[],
  setCart: (update: (now: CartLine[]) => CartLine[]) => void,
  who: { partyId: string; branchId?: string },
  date: string,
) {
  const { partyId, branchId } = who;
  const ids = [...new Set(cart.filter((l) => l.autoPrice).map((l) => l.itemId))]
    .sort()
    .join(",");

  useEffect(() => {
    if (!ids) return;
    let stale = false;
    const load =
      partyId || branchId
        ? effectivePrices({ partyId, branchId }, ids.split(","), date)
        : Promise.resolve<Record<string, string>>({});
    load
      .then((prices) => {
        if (stale) return;
        setCart((now) =>
          now.map((l) =>
            l.autoPrice
              ? {
                  ...l,
                  floorPriceMinor: prices[l.itemId],
                  unitPriceMinor:
                    prices[l.itemId] ?? l.listPriceMinor ?? l.unitPriceMinor,
                }
              : l,
          ),
        );
      })
      // When the prices cannot be read, the lines keep what they have; the bill can still be made.
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [ids, partyId, branchId, date, setCart]);
}
