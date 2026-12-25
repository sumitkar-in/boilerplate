/** Selling while the server cannot be reached (ADR 0123), shared by the web counter and the mobile app. */

const WHOLE = /^[1-9]\d{0,8}$/;

export type OfflineLine = {
  quantity: string;
  unitPriceMinor: string;
  discountMinor?: string;
  taxCodeId?: string;
  tracking?: string;
  listPriceMinor?: string;
  /** A customer's or branch's price now on the line: an offline sale may not go under it. */
  floorPriceMinor?: string;
};

/**
 * The line amounts of a sale the server cannot be asked about. Only where no arithmetic of its own is needed:
 * whole quantities, no batch or serial items, nothing off the price, and prices that already include any tax.
 * Otherwise null, and the sale has to wait.
 */
export function offlineSaleAmounts(
  lines: readonly OfflineLine[],
  pricesIncludeTax: boolean,
): { amounts: bigint[]; total: bigint } | null {
  const simple = lines.every(
    (l) =>
      WHOLE.test(l.quantity) &&
      (!l.tracking || l.tracking === "none") &&
      (pricesIncludeTax || !l.taxCodeId) &&
      BigInt(l.discountMinor || "0") === 0n &&
      BigInt(l.unitPriceMinor) >=
        BigInt(l.floorPriceMinor ?? l.listPriceMinor ?? l.unitPriceMinor),
  );
  if (!simple || lines.length === 0) return null;
  const amounts = lines.map(
    (l) => BigInt(l.quantity) * BigInt(l.unitPriceMinor),
  );
  const total = amounts.reduce((a, b) => a + b, 0n);
  return total > 0n ? { amounts, total } : null;
}

/** No answer, or one that says nothing about the request itself: the sale was not refused. */
export const isDroppedStatus = (status: number | undefined) =>
  status === undefined || [408, 429, 502, 503, 504].includes(status);

export type QueuedSale<B extends { idempotencyKey: string }> = {
  body: B;
  currency: string;
  totalMinor: string;
  soldAt: string;
  /** Set when the server refused the sale: a person has to decide. */
  problem?: string;
};

export type SaleStore<S> = {
  read: () => Promise<S[]>;
  /** Changes what is stored now, so a sale queued while another was being sent is not lost. */
  update: (change: (now: S[]) => S[]) => Promise<void>;
};

/**
 * Sends what waits, oldest first. Stops while the server is away or the session is over; a refusal is kept with
 * its reason. The server replays a key it has seen, so a sale that did arrive is not billed twice.
 */
export async function flushSales<
  B extends { idempotencyKey: string },
  S extends QueuedSale<B>,
>(
  store: SaleStore<S>,
  send: (body: B) => Promise<unknown>,
  statusOf: (error: unknown) => number | undefined,
): Promise<void> {
  for (const sale of (await store.read()).filter((s) => !s.problem)) {
    const same = (s: S) => s.body.idempotencyKey === sale.body.idempotencyKey;
    try {
      await send(sale.body);
      await store.update((now) => now.filter((s) => !same(s)));
    } catch (error) {
      const status = statusOf(error);
      if (isDroppedStatus(status) || status === 401) return;
      const problem = error instanceof Error ? error.message : String(error);
      await store.update((now) =>
        now.map((s) => (same(s) ? { ...s, problem } : s)),
      );
    }
  }
}

/**
 * Idempotency keys for one screen. The same content tried again keeps its key, so a lost answer cannot post
 * twice. `done` must be called once it is posted or queued: the next sale may be identical and is a new one.
 */
export function createAttemptKeys(newKey: () => string) {
  let last: { of: string; key: string } | null = null;
  return {
    keyFor(content: unknown): string {
      const of = JSON.stringify(content);
      if (last?.of !== of) last = { of, key: newKey() };
      return last.key;
    },
    done() {
      last = null;
    },
  };
}
