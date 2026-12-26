import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "../api";

export type PettyCashBox = {
  id: string;
  name: string;
  ledgerId: string;
  floatMinor: string;
  balanceMinor: string;
  isActive: boolean;
  custodianUserId: string | null;
};
export type CashCount = {
  id: string;
  countDate: string;
  bookMinor: string;
  countedMinor: string;
  note: string | null;
};

const BASE = "/accounting/petty-cash";

export const listBoxes = (q: { limit: number; offset: number }) =>
  apiFetch<ListResult<PettyCashBox>>(`${BASE}${buildQueryString(q)}`);
export const createBox = (body: {
  name: string;
  ledgerId: string;
  floatMinor: string;
}) => apiFetch(BASE, { method: "POST", body });
export const replenishBox = (
  id: string,
  body: {
    date: string;
    fromLedgerId: string;
    amountMinor?: string;
    idempotencyKey: string;
  },
) => apiFetch(`${BASE}/${id}/replenish`, { method: "POST", body });
export const countBox = (
  id: string,
  body: {
    date: string;
    countedMinor: string;
    note?: string;
    idempotencyKey: string;
  },
) => apiFetch(`${BASE}/${id}/count`, { method: "POST", body });
export const boxCounts = (id: string) =>
  apiFetch<CashCount[]>(`${BASE}/${id}/counts`);
export const updateBox = (
  id: string,
  body: { floatMinor?: string; isActive?: boolean; custodianUserId?: string },
) => apiFetch(`${BASE}/${id}`, { method: "PATCH", body });
