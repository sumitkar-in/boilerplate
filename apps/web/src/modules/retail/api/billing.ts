import { listQuery } from "./listQuery";
import { type ServerTableQuery } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { BillPreviewBody, Page } from "./retail";

export type Series = {
  id: string;
  code: string;
  name: string;
  prefix: string;
  isActive: boolean;
};
export type Coupon = {
  id: string;
  code: string;
  kind: "percent" | "amount";
  valueBp: number;
  valueMinor: string;
  maxUses: number | null;
  usedCount: number;
  isActive: boolean;
};
export type Draft = {
  id: string;
  label: string;
  replacesBillId: string | null;
  payload: DraftBill;
};
type DraftBill = BillPreviewBody & {
  branchId?: string;
  shipToId?: string;
  seriesId?: string;
};
export type Advance = {
  branchId?: string | null;
  id: string;
  number: string;
  advanceDate: string;
  partyId: string;
  currency: string;
  amountMinor: string;
  usedMinor: string;
};
export type OpenBill = { id: string; number: string; dueMinor: string };

export const listSeries = () => apiFetch<Series[]>("/retail/series");
export const addSeries = (body: {
  code: string;
  name: string;
  prefix: string;
}) => apiFetch<Series>("/retail/series", { method: "POST", body });
export const setSeriesActive = (id: string, isActive: boolean) =>
  apiFetch(`/retail/series/${id}`, { method: "PATCH", body: { isActive } });
export const listCoupons = () => apiFetch<Coupon[]>("/retail/coupons");
export const addCoupon = (body: {
  code: string;
  kind: "percent" | "amount";
  valueBp?: number;
  valueMinor?: string;
  maxUses?: number;
}) => apiFetch<Coupon>("/retail/coupons", { method: "POST", body });
export const setCouponActive = (id: string, isActive: boolean) =>
  apiFetch(`/retail/coupons/${id}`, { method: "PATCH", body: { isActive } });

export const listDrafts = () =>
  apiFetch<Page<Draft>>("/retail/drafts?limit=20").then((p) => p.rows);
export const addDraft = (body: {
  label: string;
  replacesBillId?: string;
  bill: DraftBill;
}) => apiFetch<Draft>("/retail/drafts", { method: "POST", body });
export const saveDraft = (id: string, body: Parameters<typeof addDraft>[0]) =>
  apiFetch<Draft>(`/retail/drafts/${id}`, { method: "PUT", body });
export const removeDraft = (id: string) =>
  apiFetch(`/retail/drafts/${id}`, { method: "DELETE" });

export const listAdvances = (q: ServerTableQuery, branchId?: string) =>
  apiFetch<Page<Advance>>(`/retail/advances${listQuery(q, branchId)}`);
export const addAdvance = (body: {
  advanceDate: string;
  partyId: string;
  modeId: string;
  reference?: string;
  amountMinor: string;
  idempotencyKey: string;
}) => apiFetch<Advance>("/retail/advances", { method: "POST", body });
export const openBills = (id: string) =>
  apiFetch<OpenBill[]>(`/retail/advances/${id}/open-bills`);
export const applyAdvance = (
  id: string,
  body: { billId: string; amountMinor: string; idempotencyKey: string },
) => apiFetch(`/retail/advances/${id}/apply`, { method: "POST", body });

export const emailBill = (id: string, to: string) =>
  apiFetch(`/retail/bills/${id}/email`, { method: "POST", body: { to } });

export const salespeople = () =>
  apiFetch<Array<{ id: string; name: string }>>("/retail/salespeople");
