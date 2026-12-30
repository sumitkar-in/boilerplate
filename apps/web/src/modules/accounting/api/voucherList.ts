import type { ListResponse, VoucherListStatus } from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type VoucherListRow = {
  id: string;
  source: "voucher" | "draft";
  status: VoucherListStatus;
  voucherDate: string;
  number: string | null;
  reference: string | null;
  kind: string;
  narration: string | null;
  totalMinor: string;
  currency: string;
};

export type VoucherListQuery = {
  search?: string;
  status?: string;
  kind?: string;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
};

export const listAllVouchers = (query: VoucherListQuery) =>
  apiFetch<ListResponse<VoucherListRow>>(
    `/accounting/vouchers/list${buildQueryString(query)}`,
  );

export const reverseVoucher = (id: string, idempotencyKey: string) =>
  apiFetch<{ number: string; awaitingApproval?: boolean }>(`/accounting/vouchers/${id}/reverse`, {
    method: "POST",
    body: { idempotencyKey },
  });
