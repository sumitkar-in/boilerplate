import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { Bill, Page } from "./retail";

export type ProfileType = "individual" | "business";
export type Customer = {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  profileType: ProfileType | null;
};
export type Standing = {
  outstandingMinor: string;
  creditLimitMinor: string | null;
  groupId: string | null;
  profileType: ProfileType | null;
  /** Null when loyalty is off. */
  points: number | null;
};
export type CustomerBill = Bill & { paidMinor: string };
export type Receipt = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherDate: string;
  currency: string;
  amountMinor: string;
  unappliedMinor: string;
};

const BASE = "/retail/customers";
const page = (q: ServerTableQuery) =>
  buildQueryString({ limit: q.limit, offset: q.offset });

export const listCustomers = (q: ServerTableQuery) =>
  apiFetch<Page<Customer>>(`${BASE}${buildQueryString(q)}`);
export const getStanding = (id: string) =>
  apiFetch<Standing>(`${BASE}/${id}/standing`);
export const customerBills = (id: string, q: ServerTableQuery) =>
  apiFetch<Page<CustomerBill>>(`${BASE}/${id}/bills${page(q)}`);
export const customerReceipts = (id: string, q: ServerTableQuery) =>
  apiFetch<Page<Receipt>>(`${BASE}/${id}/receipts${page(q)}`);
