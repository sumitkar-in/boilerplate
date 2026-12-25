import { useEffect, useState } from 'react';
import { isDroppedStatus, offlineSaleAmounts } from '@boilerplate/contracts';
import { ApiError } from '@boilerplate/ui-common';
import { branchPrices, previewBill, type BillBody, type Item, type Totals } from '../api';
import { load, save } from './storage';

export type CartLine = {
  itemId: string;
  name: string;
  quantity: string;
  unitPriceMinor: string;
  taxCodeId: string;
};

const PREVIEW_DELAY_MS = 300;
const QUANTITY = /^(?!0+(\.0+)?$)\d{1,9}(\.\d{1,4})?$/;
/** The shop's own calendar day. */
export const today = () => new Date().toLocaleDateString('en-CA');

export const billLines = (cart: CartLine[]): BillBody['lines'] =>
  cart.map(({ itemId, quantity, unitPriceMinor, taxCodeId }) => ({
    itemId,
    quantity,
    unitPriceMinor,
    ...(taxCodeId ? { taxCodeId } : {}),
  }));

/** The cart and its total: the server's, or one worked out on the device for a simple sale without a connection. */
export function useCart(inclusive: boolean, currency: string, branchId: string) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [totals, setTotals] = useState<(Totals & { offline?: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The branch's own prices; the last ones seen are used when the server cannot be asked.
  const ids = cart.map((l) => l.itemId).sort().join(',');
  useEffect(() => {
    if (!branchId || !ids) return;
    let stale = false;
    const key = `retail.prices.${branchId}`;
    void branchPrices(branchId, ids.split(','), today())
      .then(async (prices) => {
        await save(key, { ...(await load<Record<string, string>>(key, {})), ...prices });
        return prices;
      })
      .catch(() => load<Record<string, string>>(key, {}))
      .then((prices) => {
        if (stale) return;
        setCart((now) =>
          now.some((l) => prices[l.itemId] && prices[l.itemId] !== l.unitPriceMinor)
            ? now.map((l) => ({ ...l, unitPriceMinor: prices[l.itemId] ?? l.unitPriceMinor }))
            : now,
        );
      });
    return () => {
      stale = true;
    };
  }, [branchId, ids]);

  useEffect(() => {
    let stale = false;
    setTotals(null);
    setError(null);
    if (!cart.length || !cart.every((l) => QUANTITY.test(l.quantity))) return;
    const timer = setTimeout(() => {
      previewBill({
        billDate: today(),
        priceInclusive: inclusive,
        ...(branchId ? { branchId } : {}),
        lines: billLines(cart),
      }).then(
        (found) => !stale && setTotals(found),
        (e: unknown) => {
          if (stale) return;
          const local =
            isDroppedStatus(e instanceof ApiError ? e.status : undefined) && currency
              ? offlineSaleAmounts(cart, inclusive)
              : null;
          if (local)
            setTotals({ currency, totalMinor: local.total.toString(), taxMinor: '0', offline: true });
          else setError(e instanceof Error ? e.message : 'Could not total the sale');
        },
      );
    }, PREVIEW_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [cart, inclusive, currency, branchId]);

  const add = (item: Item) =>
    setCart((now) =>
      now.some((l) => l.itemId === item.id)
        ? now.map((l) =>
            l.itemId === item.id ? { ...l, quantity: String(Math.floor(Number(l.quantity)) + 1) } : l,
          )
        : [
            ...now,
            {
              itemId: item.id,
              name: item.name,
              quantity: '1',
              unitPriceMinor: item.salePriceMinor ?? '0',
              taxCodeId: item.taxCodeId ?? '',
            },
          ],
    );
  const setQuantity = (itemId: string, quantity: string) =>
    setCart((now) => now.map((l) => (l.itemId === itemId ? { ...l, quantity } : l)));
  const remove = (itemId: string) => setCart((now) => now.filter((l) => l.itemId !== itemId));

  return { cart, totals, error, add, setQuantity, remove, clear: () => setCart([]) };
}
