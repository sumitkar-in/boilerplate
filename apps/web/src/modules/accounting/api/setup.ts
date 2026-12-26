import { apiFetch } from "../../../core/api-client";
import type { Nature } from "./index";

export type GroupInput = {
  name?: string;
  nature?: Nature;
  parentId?: string | null;
  schedule?: string;
  statementSection?: string | null;
};
export type LedgerInput = {
  name?: string;
  code?: string;
  nature?: Nature;
  groupId?: string;
  isContra?: boolean;
  isActive?: boolean;
  description?: string;
  gstApplicable?: boolean;
  tdsApplicable?: boolean;
  requiresCostCentre?: boolean;
  requiresBranch?: boolean;
  defaultCostCentreId?: string | null;
};
export type VoucherTypeInput = {
  code?: string;
  name?: string;
  kind?: string;
  isActive?: boolean;
};
export type SeriesInput = {
  voucherTypeId?: string;
  code?: string;
  name?: string;
  prefixTemplate?: string;
  padding?: number;
  resetPolicy?: string;
  fiscalYearStartMonth?: number;
  isDefault?: boolean;
  isActive?: boolean;
};

const send = <T>(path: string, method: "POST" | "PATCH", body: object) =>
  apiFetch<T>(path, { method, body });

export const createGroup = (b: GroupInput) =>
  send("/accounting/groups", "POST", b);
export const updateGroup = (id: string, b: GroupInput) =>
  send(`/accounting/groups/${id}`, "PATCH", b);
export const postLedgerOpening = (
  id: string,
  b: {
    date: string;
    side: "debit" | "credit";
    amountMinor: string;
    idempotencyKey: string;
  },
) =>
  apiFetch<{ number: string }>(`/accounting/ledgers/${id}/opening-balance`, {
    method: "POST",
    body: b,
  });
export const mergeLedger = (
  id: string,
  b: { targetId: string; date: string; idempotencyKey: string },
) =>
  apiFetch<{ voucherIds: string[] }>(`/accounting/ledgers/${id}/merge`, {
    method: "POST",
    body: b,
  });
export const createLedger = (b: LedgerInput) =>
  send("/accounting/ledgers", "POST", b);
export const updateLedger = (id: string, b: LedgerInput) =>
  send(`/accounting/ledgers/${id}`, "PATCH", b);
export const createVoucherType = (b: VoucherTypeInput) =>
  send("/accounting/voucher-types", "POST", b);
export const updateVoucherType = (id: string, b: VoucherTypeInput) =>
  send(`/accounting/voucher-types/${id}`, "PATCH", b);
export const createSeries = (b: SeriesInput) =>
  send("/accounting/series", "POST", b);
export const updateSeries = (id: string, b: SeriesInput) =>
  send(`/accounting/series/${id}`, "PATCH", b);
