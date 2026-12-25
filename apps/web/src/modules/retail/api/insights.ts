import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type DemandRow = {
  itemId: string;
  item: string;
  onHand: string;
  perWeek: number;
  daysLeft: number | null;
  suggestedOrder: number;
  flag: "reorder" | "not-selling" | "ok";
};
export type Demand = {
  rows: DemandRow[];
  total: number;
  historyWeeks: number;
  coverDays: number;
  leadDays: number;
};
export type Unusual = {
  currency: string | null;
  bills: Array<{
    kind:
      | "large-discount"
      | "large-bill"
      | "possible-duplicate"
      | "same-day-return";
    date: string;
    number: string;
    totalMinor: string;
  }>;
  cashiers: Array<{
    cashierId: string;
    cashier: string;
    soldMinor: string;
    returnedMinor: string;
  }>;
};

export const getDemand = (q: { date: string; limit: number; offset: number }) =>
  apiFetch<Demand>(`/retail/insights/demand${buildQueryString(q)}`);
export const getUnusual = (q: { from: string; to: string }) =>
  apiFetch<Unusual>(`/retail/insights/unusual${buildQueryString(q)}`);
