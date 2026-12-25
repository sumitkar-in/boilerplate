import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { Page } from "./retail";

export type Address = {
  id: string;
  label: string;
  address: string;
  city: string | null;
  postalCode: string | null;
};
export type AddressBody = { label: string; address: string; city?: string };
export type Group = { id: string; name: string };
export type Price = {
  id: string;
  itemId: string;
  partyId: string | null;
  groupId: string | null;
  branchId: string | null;
  priceMinor: string;
  currency: string;
  validFrom: string;
};
export type PriceBody = {
  itemId: string;
  branchId?: string;
  partyId?: string;
  groupId?: string;
  priceMinor: string;
  validFrom: string;
};

const BASE = "/retail/customers";

export const listAddresses = (partyId: string) =>
  apiFetch<Address[]>(`${BASE}/${partyId}/addresses`);
export const addAddress = (partyId: string, body: AddressBody) =>
  apiFetch(`${BASE}/${partyId}/addresses`, { method: "POST", body });
export const removeAddress = (partyId: string, id: string) =>
  apiFetch(`${BASE}/${partyId}/addresses/${id}`, { method: "DELETE" });

export const setProfileType = (partyId: string, profileType: string) =>
  apiFetch(`${BASE}/${partyId}/profile-type`, {
    method: "PUT",
    body: { profileType },
  });

export const listGroups = () => apiFetch<Group[]>(`${BASE}/groups`);
export const createGroup = (name: string) =>
  apiFetch(`${BASE}/groups`, { method: "POST", body: { name } });
export const removeGroup = (id: string) =>
  apiFetch(`${BASE}/groups/${id}`, { method: "DELETE" });
export const assignGroup = (partyId: string, groupId: string | null) =>
  apiFetch(`${BASE}/${partyId}/group`, { method: "PUT", body: { groupId } });

export const effectivePrices = (
  who: { partyId?: string; branchId?: string },
  itemIds: string[],
  date: string,
) => {
  const query = new URLSearchParams({ itemIds: itemIds.join(","), date });
  if (who.partyId) query.set("partyId", who.partyId);
  if (who.branchId) query.set("branchId", who.branchId);
  return apiFetch<{ prices: Record<string, string> }>(
    `/retail/prices/effective?${query}`,
  ).then((p) => p.prices);
};

export const listPrices = (q: ServerTableQuery) =>
  apiFetch<Page<Price>>(`/retail/prices${buildQueryString(q)}`);
export const createPrice = (body: PriceBody) =>
  apiFetch("/retail/prices", { method: "POST", body });
export const removePrice = (id: string) =>
  apiFetch(`/retail/prices/${id}`, { method: "DELETE" });

export type PriceCsvStatus = {
  state: string;
  failedReason?: string;
  result?: {
    csv?: string;
    imported?: number;
    errors?: Array<{ row: number; message: string }>;
  };
};
export const startPriceExport = () =>
  apiFetch<{ jobId: string }>("/retail/price-csv/export", { method: "POST" });
export const startPriceImport = (csv: string) =>
  apiFetch<{ jobId: string }>("/retail/price-csv/import", {
    method: "POST",
    body: { csv },
  });
export const priceCsvStatus = (jobId: string) =>
  apiFetch<PriceCsvStatus>(`/retail/price-csv/${jobId}`);

export type Messaging = {
  dueAlertDays: number | null;
  overdueEveryDays: number | null;
  receipts: boolean;
};
export const getMessaging = () =>
  apiFetch<Messaging>("/retail/customers/messaging");
export const saveMessaging = (body: Messaging) =>
  apiFetch<Messaging>("/retail/customers/messaging", { method: "PUT", body });
