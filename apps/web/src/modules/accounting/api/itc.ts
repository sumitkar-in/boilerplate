import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type ItcLine = {
  id: string;
  number: string;
  date: string;
  component: string;
  currency: string;
  amountMinor: string;
  reversedMinor: string;
  reclaimedMinor: string;
  pendingMinor: string;
  reversibleMinor: string;
  reclaimableMinor: string;
  /** What to give back because the supplier is still unpaid. */
  giveBackMinor: string;
};
export type ItcKind = "reverse" | "reclaim";

export const listItc = (q: { unpaid?: string; limit: number; offset: number }) =>
  apiFetch<ListResult<ItcLine>>(`/accounting/itc${buildQueryString(q)}`);
export const adjustItc = (
  lineId: string,
  kind: ItcKind,
  body: {
    amountMinor: string;
    date: string;
    reason: string;
    idempotencyKey: string;
    expenseLedgerId?: string;
  },
) =>
  apiFetch<{ posted?: boolean }>(`/accounting/itc/${lineId}/${kind}`, {
    method: "POST",
    body,
  });
