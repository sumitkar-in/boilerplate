import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import { lookupItem, type ItemRef } from "../../api/refs";
import { addToCart } from "./cart";
import type { useCounter } from "./useCounter";
import { useScanner } from "./useScanner";

/** Puts items in the cart, by a pick or by a scanned code. */
export function useAddItem(counter: ReturnType<typeof useCounter>) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { setCart, setInclusive } = counter;
  const empty = counter.cart.length === 0;

  const add = useCallback(
    (item: ItemRef) => {
      if (empty && item.priceIncludesTax) setInclusive(true);
      // Built from the latest cart, so scans in quick succession are all kept.
      setCart((cart) => addToCart(cart, item));
    },
    [empty, setCart, setInclusive],
  );
  const addCode = useCallback(
    async (code: string) => {
      try {
        const item = await lookupItem(code);
        if (item) add(item);
        else showToast(t("retail.counter.unknownCode", { code }), "error");
        return Boolean(item);
      } catch {
        showToast(t("retail.failed"), "error");
        return false;
      }
    },
    [add, showToast, t],
  );
  useScanner(addCode);
  return { add, addCode };
}
