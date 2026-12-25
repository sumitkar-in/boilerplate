import { useRef, useState } from 'react';
import { isDroppedStatus, offlineSaleAmounts } from '@boilerplate/contracts';
import { ApiError } from '@boilerplate/ui-common';
import { createBill } from '../api';
import { money } from '../components/money';
import { billLines, today, type useCart } from './useCart';
import type { Sale } from './useOutbox';

const newKey = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

/** Posts the sale, or keeps it on the device when the server cannot be reached and the total is certain. */
export function useCheckout(
  cart: ReturnType<typeof useCart>,
  inclusive: boolean,
  queue: (sale: Sale) => Promise<void>,
) {
  const [saving, setSaving] = useState(false);
  // The same sale tried again keeps its key, so it can never be billed twice.
  const attempt = useRef({ of: '', key: '' });
  const busy = useRef(false);

  async function pay(modeId: string) {
    const totals = cart.totals;
    if (!totals || busy.current) return null;
    busy.current = true;
    setSaving(true);
    const sale = {
      billDate: today(),
      priceInclusive: inclusive,
      lines: billLines(cart.cart),
      payments: [{ modeId, amountMinor: totals.totalMinor }],
    };
    const of = JSON.stringify(sale);
    if (attempt.current.of !== of) attempt.current = { of, key: newKey() };
    const body = { ...sale, idempotencyKey: attempt.current.key };
    try {
      const bill = await createBill(body);
      cart.clear();
      return { title: `Bill ${bill.number}`, message: money(bill.currency, bill.totalMinor) };
    } catch (e) {
      const dropped = isDroppedStatus(e instanceof ApiError ? e.status : undefined);
      const local = offlineSaleAmounts(cart.cart, inclusive);
      if (!dropped || local?.total.toString() !== totals.totalMinor)
        return { title: 'Not billed', message: e instanceof Error ? e.message : 'Try again' };
      await queue({
        body,
        currency: totals.currency,
        totalMinor: totals.totalMinor,
        soldAt: new Date().toISOString(),
      });
      cart.clear();
      return { title: 'Kept on this device', message: 'It is billed when the connection is back. Not a tax invoice.' };
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return { pay, saving };
}
