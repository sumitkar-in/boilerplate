import type { PartySide } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export const BALANCE_AMOUNTS = [
  "bills",
  "overdue",
  "unapplied",
  "other",
  "balance",
] as const;
export type BalanceAmount = (typeof BALANCE_AMOUNTS)[number];

export type PartyBalanceRow = Record<BalanceAmount, string> & {
  partyId: string;
  partyCode: string;
  partyName: string;
  ledgerId: string;
  oldestDueDate: string | null;
};

export type OpenBillRow = {
  billId: string;
  voucherId: string;
  billNo: string;
  billDate: string;
  dueDate: string;
  currency: string;
  partyName: string;
  amount: string;
  outstanding: string;
  compared: string | null;
  overdueDays: number;
  bucket: string;
};

export type BalanceFilters = {
  asOf?: string;
  branchId?: string;
  partyId?: string;
  search?: string;
  compareTo?: string;
};

type Page = { limit: number; offset: number };
const base = (side: PartySide) => `/accounting/${side}s`;

export const listPartyBalances = (
  side: PartySide,
  query: BalanceFilters & Page,
) =>
  apiFetch<{
    rows: PartyBalanceRow[];
    total: number;
    totals: Record<BalanceAmount, string>;
    currency: string | null;
  }>(`${base(side)}${buildQueryString(query)}`);

export const listOpenBills = (side: PartySide, query: BalanceFilters & Page) =>
  apiFetch<{
    rows: OpenBillRow[];
    total: number;
    totals: { outstanding: string; compared: string };
  }>(`${base(side)}/bills${buildQueryString(query)}`);
