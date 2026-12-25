import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export const PROVIDERS = ["shopify", "woocommerce"] as const;
export const ORDER_STATUSES = [
  "ready",
  "unpaid",
  "billed",
  "return_needed",
  "cancelled",
  "ignored",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type Store = {
  id: string;
  provider: (typeof PROVIDERS)[number];
  name: string;
  isActive: boolean;
  modeId: string;
  branchId: string | null;
  warehouseId: string | null;
  shippingItemId: string | null;
};
export type StoreOrder = {
  id: string;
  store: string;
  number: string;
  orderedOn: string;
  currency: string;
  total: string;
  status: OrderStatus;
  problem: string | null;
  billId: string | null;
};
export type StoreBody = Partial<Omit<Store, "id">> & { secret?: string };

const BASE = "/retail/stores";
export const listStores = () => apiFetch<{ path: string; rows: Store[] }>(BASE);
export const addStore = (body: StoreBody) =>
  apiFetch(BASE, { method: "POST", body });
export const updateStore = (id: string, body: StoreBody) =>
  apiFetch(`${BASE}/${id}`, { method: "PATCH", body });

export const listStoreOrders = (q: ServerTableQuery, status: string) =>
  apiFetch<{ rows: StoreOrder[]; total: number }>(
    `${BASE}/orders${buildQueryString({ ...q, ...(status && { status }) })}`,
  );
export const billStoreOrder = (id: string, billDate: string) =>
  apiFetch<{ billId: string }>(`${BASE}/orders/${id}/bill`, {
    method: "POST",
    body: { billDate },
  });
export const ignoreStoreOrder = (id: string) =>
  apiFetch(`${BASE}/orders/${id}/ignore`, { method: "POST" });

/** The full address a shop is told to deliver to. */
export const hookUrl = (path: string, id: string) =>
  new URL(
    `${(import.meta.env.VITE_API_URL || "/api/v1").replace(/\/$/, "")}${path}/${id}`,
    window.location.origin,
  ).toString();
