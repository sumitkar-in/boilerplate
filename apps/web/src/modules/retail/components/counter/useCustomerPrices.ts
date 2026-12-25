import { useEffect } from "react";
import { customerPrices } from "../../api/customerExtras";
import type { CartLine } from "./cart";

/**
 * Puts the chosen customer's special prices on the lines whose price nobody typed. Held, reissued and hand-priced
 * lines are left as they are.
 */
export function useCustomerPrices(
  cart: CartLine[],
  setCart: (update: (now: CartLine[]) => CartLine[]) => void,
  partyId: string,
  date: string,
) {
  const ids = [...new Set(cart.filter((l) => l.autoPrice).map((l) => l.itemId))]
    .sort()
    .join(",");

  useEffect(() => {
    if (!ids) return;
    let stale = false;
    const load = partyId
      ? customerPrices(partyId, ids.split(","), date)
      : Promise.resolve<Record<string, string>>({});
    load
      // Without the special prices the item's own price stands; the bill can still be made.
      .catch((): Record<string, string> => ({}))
      .then((prices) => {
        if (stale) return;
        setCart((now) =>
          now.map((l) =>
            l.autoPrice
              ? {
                  ...l,
                  unitPriceMinor:
                    prices[l.itemId] ?? l.listPriceMinor ?? l.unitPriceMinor,
                }
              : l,
          ),
        );
      });
    return () => {
      stale = true;
    };
  }, [ids, partyId, date, setCart]);
}
