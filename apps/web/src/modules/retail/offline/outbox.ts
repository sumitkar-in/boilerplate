import { ApiError } from "@boilerplate/ui-common";
import { createBill } from "../api/retail";

export type BillBody = Parameters<typeof createBill>[0];
export type OfflineSale = {
  body: BillBody;
  currency: string;
  totalMinor: string;
  soldAt: string;
  /** Set when the server refused the sale: a person has to decide. */
  problem?: string;
};

/** The server could not be reached or could not answer; nothing says the sale was refused. */
export const isDropped = (e: unknown) =>
  !(e instanceof ApiError) || [408, 429, 502, 503, 504].includes(e.status);

const listeners = new Set<() => void>();
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

/** One queue for each company and user, so a sale is only ever sent as the person who made it. */
export const outboxKey = (tenantId: string, userId: string) =>
  `retail.outbox.${tenantId}.${userId}`;

export const rawOutbox = (key: string) => localStorage.getItem(key) ?? "[]";
export const readOutbox = (key: string): OfflineSale[] =>
  JSON.parse(rawOutbox(key));

const write = (key: string, sales: OfflineSale[]) => {
  localStorage.setItem(key, JSON.stringify(sales));
  listeners.forEach((l) => l());
};
const idOf = (sale: OfflineSale) => sale.body.idempotencyKey;

export const queueSale = (key: string, sale: OfflineSale) =>
  write(key, [...readOutbox(key), sale]);
export const dropSale = (key: string, id: string) =>
  write(
    key,
    readOutbox(key).filter((s) => idOf(s) !== id),
  );
export const retrySale = (key: string, id: string) =>
  write(
    key,
    readOutbox(key).map((s) =>
      idOf(s) === id ? { ...s, problem: undefined } : s,
    ),
  );

let sending = false;

async function send(key: string) {
  for (const sale of readOutbox(key).filter((s) => !s.problem)) {
    try {
      // The server replays a key it has seen, so a sale that did arrive is not billed twice.
      await createBill(sale.body);
      dropSale(key, idOf(sale));
    } catch (e) {
      if (isDropped(e) || (e instanceof ApiError && e.status === 401)) return;
      const problem = e instanceof Error ? e.message : String(e);
      write(
        key,
        readOutbox(key).map((s) =>
          idOf(s) === idOf(sale) ? { ...s, problem } : s,
        ),
      );
    }
  }
}

/** Sends what is waiting, oldest first; only one tab does it at a time. */
export async function syncOutbox(key: string) {
  if (sending || !navigator.onLine) return;
  sending = true;
  try {
    if (navigator.locks) await navigator.locks.request(key, () => send(key));
    else await send(key);
  } finally {
    sending = false;
  }
}
