import {
  createAttemptKeys,
  flushSales,
  offlineSaleAmounts,
  type QueuedSale,
} from '@boilerplate/contracts';

type Body = { idempotencyKey: string };
const sale = (id: string): QueuedSale<Body> => ({
  body: { idempotencyKey: id },
  currency: 'INR',
  totalMinor: '100',
  soldAt: '2026-12-01T10:00:00Z',
});

function memory(...ids: string[]) {
  let sales = ids.map(sale);
  return {
    now: () => sales,
    store: {
      read: () => Promise.resolve(sales),
      update: (change: (s: typeof sales) => typeof sales) => {
        sales = change(sales);
        return Promise.resolve();
      },
    },
  };
}
const statusOf = (e: unknown) => (e as { status?: number }).status;
const failure = (status?: number) =>
  Object.assign(new Error('refused'), { status });

describe('sales waiting to be sent', () => {
  it('sends oldest first and forgets what arrived', async () => {
    const m = memory('a', 'b');
    const sent: string[] = [];
    await flushSales(
      m.store,
      (b: Body) => Promise.resolve(sent.push(b.idempotencyKey)),
      statusOf,
    );
    expect(sent).toEqual(['a', 'b']);
    expect(m.now()).toEqual([]);
  });

  it('keeps everything while the server is away or the session is over', async () => {
    for (const status of [undefined, 503, 401]) {
      const m = memory('a', 'b');
      await flushSales(
        m.store,
        () => Promise.reject(failure(status)),
        statusOf,
      );
      expect(m.now()).toHaveLength(2);
      expect(m.now().every((s) => !s.problem)).toBe(true);
    }
  });

  it('marks a refused sale, sends the rest and does not try it again', async () => {
    const m = memory('a', 'b');
    let tries = 0;
    const send = (b: Body) => {
      tries += 1;
      return b.idempotencyKey === 'a'
        ? Promise.reject(failure(409))
        : Promise.resolve();
    };
    await flushSales(m.store, send, statusOf);
    await flushSales(m.store, send, statusOf);
    expect(tries).toBe(2);
    expect(m.now().map((s) => [s.body.idempotencyKey, s.problem])).toEqual([
      ['a', 'refused'],
    ]);
  });
});

describe('totalling a sale without the server', () => {
  const line = { quantity: '2', unitPriceMinor: '150' };

  it('adds whole lines', () => {
    expect(offlineSaleAmounts([line, line], false)?.total).toBe(600n);
  });

  it('refuses what needs the server', () => {
    for (const bad of [
      { ...line, quantity: '1.5' },
      { ...line, tracking: 'serial' },
      { ...line, taxCodeId: 't' },
      { ...line, discountMinor: '1' },
      { ...line, floorPriceMinor: '200' },
    ])
      expect(offlineSaleAmounts([bad], false)).toBeNull();
    expect(offlineSaleAmounts([], false)).toBeNull();
    expect(offlineSaleAmounts([{ ...line, taxCodeId: 't' }], true)?.total).toBe(
      300n,
    );
  });
});

describe('keys for posting a sale', () => {
  it('keeps a key for a retry and takes a new one for the next sale', () => {
    let n = 0;
    const keys = createAttemptKeys(() => `k${(n += 1)}`);
    const sale = { item: 'pen', quantity: '1' };
    const first = keys.keyFor(sale);
    expect(keys.keyFor({ ...sale })).toBe(first);
    keys.done();
    expect(keys.keyFor(sale)).not.toBe(first);
    expect(keys.keyFor({ ...sale, quantity: '2' })).toBe('k3');
  });
});
