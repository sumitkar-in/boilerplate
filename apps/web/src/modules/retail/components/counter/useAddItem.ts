import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@boilerplate/ui-common";
import { isSingleUnit, type ItemTracking } from "../../../../core/lots";
import { lookupCode, type ItemRef } from "../../api/refs";
import { addToCart } from "./cart";
import type { useCounter } from "./useCounter";
import { useScanner } from "./useScanner";

/** Puts items in the cart, by a pick or by a scanned code (barcode, SKU, serial or IMEI). */
export function useAddItem(
  counter: ReturnType<typeof useCounter>,
  warehouseId: string,
) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { setCart, setInclusive } = counter;
  const empty = counter.cart.length === 0;

  const add = useCallback(
    (item: ItemRef, lotId?: string) => {
      if (empty && item.priceIncludesTax) setInclusive(true);
      // Built from the latest cart, so scans in quick succession are all kept.
      setCart((cart) => addToCart(cart, item, lotId));
    },
    [empty, setCart, setInclusive],
  );
  const addCode = useCallback(
    async (code: string) => {
      try {
        const { item, lot } = await lookupCode(code);
        const fail = (key: string, values: object = {}) => {
          showToast(t(key, { code, ...values }), "error");
          return false;
        };
        if (!item) return fail("retail.counter.unknownCode");
        if (lot && isSingleUnit(item.tracking as ItemTracking)) {
          const here = lot.stock.some((s) => s.warehouseId === warehouseId);
          if (!here)
            return lot.stock[0]
              ? fail("retail.counter.unitElsewhere", {
                  warehouse: lot.stock[0].warehouse,
                })
              : fail("retail.counter.unitSold");
          if (counter.cart.some((l) => l.lotId === lot.lotId))
            return fail("retail.counter.unitOnBill");
        }
        add(item, lot?.lotId);
        return true;
      } catch {
        showToast(t("retail.failed"), "error");
        return false;
      }
    },
    [add, counter.cart, warehouseId, showToast, t],
  );
  useScanner(addCode);
  return { add, addCode };
}
