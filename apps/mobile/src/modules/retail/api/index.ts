import { buildQueryString } from '@boilerplate/ui-common';
import { apiFetch } from '../../../core/api-client';

export type Item = {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
  tracking?: string;
  salePriceMinor?: string | null;
  taxCodeId?: string | null;
  isActive?: boolean;
};
export type PaymentMode = { id: string; name: string; isActive: boolean; kind: string };
export type BillBody = {
  billDate: string;
  priceInclusive: boolean;
  branchId?: string;
  lines: Array<{ itemId: string; quantity: string; unitPriceMinor: string; taxCodeId?: string }>;
  payments: Array<{ modeId: string; amountMinor: string }>;
  idempotencyKey: string;
};
export type Totals = { currency: string; totalMinor: string; taxMinor: string };
export type Bill = {
  id: string;
  number: string;
  billDate: string;
  status: string;
  currency: string;
  totalMinor: string;
};
export type Day = {
  currency: string | null;
  bills: number;
  returns: number;
  totalMinor: string;
  returnedMinor: string;
  byMode: Array<{ modeId: string; name: string; amountMinor: string }>;
};

/** The server's largest page. */
const PAGE = 500;
const SEARCH_PAGE = 20;

/** Batch and serial items are sold on the web, where the unit is chosen. */
const sellable = (i: Item) => i.isActive !== false && (!i.tracking || i.tracking === 'none');

const itemPage = (q: { limit: number; offset: number; search?: string }) =>
  apiFetch<{ rows: Item[]; total: number }>(`/inventory/items${buildQueryString(q)}`);

/** Every item, page by page: the copy kept on the device for selling without a connection. */
export async function listItems(): Promise<Item[]> {
  const all: Item[] = [];
  for (;;) {
    const page = await itemPage({ limit: PAGE, offset: all.length });
    all.push(...page.rows);
    if (!page.rows.length || all.length >= page.total) return all.filter(sellable);
  }
}
export const searchItems = (search: string) =>
  itemPage({ search, limit: SEARCH_PAGE, offset: 0 }).then((p) => p.rows.filter(sellable));

export type Branch = { id: string; name: string; isActive: boolean };
/** The branches this user may sell for, and whether one has to be chosen. */
export async function myBranches() {
  const [all, mine] = await Promise.all([
    apiFetch<{ rows: Branch[] }>(`/org/branches${buildQueryString({ limit: PAGE })}`),
    apiFetch<{ restricted: boolean; branchIds: string[] }>('/org/me/branches'),
  ]);
  return {
    restricted: mine.restricted,
    branches: all.rows.filter((b) => b.isActive && (!mine.restricted || mine.branchIds.includes(b.id))),
  };
}

/** A branch's special prices for the items in the cart. */
export const branchPrices = (branchId: string, itemIds: string[], date: string) =>
  apiFetch<{ prices: Record<string, string> }>(
    `/retail/prices/effective${buildQueryString({ branchId, itemIds: itemIds.join(','), date })}`,
  ).then((p) => p.prices);

export const listModes = () =>
  apiFetch<PaymentMode[]>('/retail/payment-modes').then((m) =>
    // Gateway and UPI payments need their own screens on the web.
    m.filter((x) => x.isActive && (x.kind === 'cash' || x.kind === 'card' || x.kind === 'bank')),
  );
export const previewBill = (body: Omit<BillBody, 'payments' | 'idempotencyKey'>) =>
  apiFetch<Totals>('/retail/bills/preview', { method: 'POST', body });
export const createBill = (body: BillBody) =>
  apiFetch<Bill>('/retail/bills', { method: 'POST', body });
export const recentBills = () =>
  apiFetch<{ rows: Bill[] }>(`/retail/bills${buildQueryString({ limit: 20, offset: 0 })}`).then((p) => p.rows);
export const dayReport = (date: string) => apiFetch<Day>(`/retail/reports/day?date=${date}`);
