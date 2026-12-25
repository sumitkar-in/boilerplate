import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { flushSales, type QueuedSale } from '@boilerplate/contracts';
import { ApiError, useTenant } from '@boilerplate/ui-common';
import { createBill, type BillBody } from '../api';
import { load, save } from './storage';

export type Sale = QueuedSale<BillBody>;

const RETRY_MS = 30_000;

/** The sales of this user waiting on the device, sent when the server answers again. */
export function useOutbox() {
  const { tenantId, user } = useTenant();
  const key = `retail.outbox.${tenantId}.${user?.userId}`;
  const [sales, setSales] = useState<Sale[]>([]);
  // One write at a time: a sale queued while another is being sent must not be overwritten.
  const writing = useRef<Promise<void>>(Promise.resolve());
  const sending = useRef(false);

  const read = useCallback(() => load<Sale[]>(key, []), [key]);
  const update = useCallback(
    (change: (now: Sale[]) => Sale[]) => {
      writing.current = writing.current
        .catch(() => undefined)
        .then(async () => {
          const next = change(await read());
          await save(key, next);
          setSales(next);
        });
      return writing.current;
    },
    [key, read],
  );

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      await flushSales({ read, update }, createBill, (e) => (e instanceof ApiError ? e.status : undefined));
    } finally {
      sending.current = false;
    }
  }, [read, update]);

  useEffect(() => {
    void read().then(setSales);
    void send();
    const timer = setInterval(() => void send(), RETRY_MS);
    const woke = AppState.addEventListener('change', (s) => s === 'active' && void send());
    return () => {
      clearInterval(timer);
      woke.remove();
    };
  }, [read, send]);

  return {
    sales,
    queue: (sale: Sale) => update((now) => [...now, sale]),
    drop: (id: string) => update((now) => now.filter((s) => s.body.idempotencyKey !== id)),
    retry: (id: string) =>
      update((now) =>
        now.map((s) => (s.body.idempotencyKey === id ? { ...s, problem: undefined } : s)),
      ).then(send),
  };
}
