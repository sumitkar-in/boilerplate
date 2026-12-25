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

/** The server's largest page: the list kept on the device for searching without a connection. */
const CATALOGUE = 500;

export const listItems = () =>
  apiFetch<{ rows: Item[] }>(`/inventory/items${buildQueryString({ limit: CATALOGUE, offset: 0 })}`).then(
    (p) => p.rows.filter((i) => i.isActive !== false && (!i.tracking || i.tracking === 'none')),
  );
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
