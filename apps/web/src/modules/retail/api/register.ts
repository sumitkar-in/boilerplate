import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { Page } from "./retail";

export type RegisterSession = {
  id: string;
  till: string;
  currency: string;
  openedAt: string;
  closedAt: string | null;
  openingMinor: string;
  expectedMinor: string | null;
  countedMinor: string | null;
  differenceMinor: string | null;
};
export type RegisterTotals = {
  opening: string;
  sales: string;
  advances: string;
  paidIn: string;
  refunds: string;
  paidOut: string;
  expected: string;
};
export type CurrentRegister = {
  session: RegisterSession | null;
  totals?: RegisterTotals;
};

const BASE = "/retail/register";

export const currentRegister = () =>
  apiFetch<CurrentRegister>(`${BASE}/current`);
export const listSessions = (q: ServerTableQuery) =>
  apiFetch<Page<RegisterSession>>(
    `${BASE}/sessions${buildQueryString({ limit: q.limit, offset: q.offset })}`,
  );
export const openRegister = (body: {
  till: string;
  modeId: string;
  openingMinor: string;
  branchId?: string;
}) => apiFetch(`${BASE}/sessions`, { method: "POST", body });
export const moveCash = (
  id: string,
  body: {
    direction: "in" | "out";
    amountMinor: string;
    ledgerId: string;
    reason: string;
    idempotencyKey: string;
  },
) => apiFetch(`${BASE}/sessions/${id}/movements`, { method: "POST", body });
export const closeRegister = (
  id: string,
  body: { countedMinor: string; note?: string },
) => apiFetch(`${BASE}/sessions/${id}/close`, { method: "POST", body });
