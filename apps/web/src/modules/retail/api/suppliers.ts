import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { Page } from "./retail";

export type Supplier = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
};
export type Due = {
  id: string;
  partyName: string;
  billNo: string;
  billDate: string;
  dueDate: string | null;
  currency: string;
  outstandingMinor: string;
};
export type Payment = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherDate: string;
  currency: string;
  amountMinor: string;
};
export type Reminders = {
  enabled: boolean;
  recipients: string[];
  daysBefore: number;
};

const BASE = "/retail/suppliers";
const page = (q: ServerTableQuery) =>
  buildQueryString({ limit: q.limit, offset: q.offset });

export const listSuppliers = (q: ServerTableQuery) =>
  apiFetch<Page<Supplier>>(`${BASE}${buildQueryString(q)}`);
export const allDues = (q: ServerTableQuery) =>
  apiFetch<Page<Due>>(`${BASE}/dues${page(q)}`);
export const supplierBills = (id: string, q: ServerTableQuery) =>
  apiFetch<Page<Due>>(`${BASE}/${id}/bills${page(q)}`);
export const supplierPayments = (id: string, q: ServerTableQuery) =>
  apiFetch<Page<Payment>>(`${BASE}/${id}/payments${page(q)}`);
export const supplierStanding = (id: string) =>
  apiFetch<{ outstandingMinor: string }>(`${BASE}/${id}/standing`);
export const getReminders = () => apiFetch<Reminders>(`${BASE}/reminders`);
export const saveReminders = (body: Reminders) =>
  apiFetch<Reminders>(`${BASE}/reminders`, { method: "PUT", body });
