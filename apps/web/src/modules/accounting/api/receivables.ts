import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListParams, ListResult } from "./index";

export type Direction = "receivable" | "payable";
export type PartyKind = "customer" | "vendor" | "both";
export type Party = {
  id: string;
  code: string;
  name: string;
  kind: PartyKind;
  email: string | null;
  phone: string | null;
  taxId: string | null;
  isActive: boolean;
};
export type PartyInput = {
  code?: string;
  kind?: PartyKind;
  name?: string;
  email?: string;
  phone?: string;
  taxId?: string;
  isActive?: boolean;
};

export type PartyListParams = ListParams & { registrationType?: string };
export const listPartyPage = (p: PartyListParams) =>
  apiFetch<ListResult<Party>>(`/accounting/parties${buildQueryString(p)}`);
export const createParty = (b: PartyInput) =>
  apiFetch<Party>("/accounting/parties", { method: "POST", body: b });
export const updateParty = (id: string, b: PartyInput) =>
  apiFetch<Party>(`/accounting/parties/${id}`, { method: "PATCH", body: b });
export const deleteParty = (id: string) =>
  apiFetch<{ ok: boolean }>(`/accounting/parties/${id}`, { method: "DELETE" });

export type BillStatus = "open" | "settled" | "reversed";
export type Bill = {
  id: string;
  voucherId: string;
  partyId: string;
  partyCode: string;
  partyName: string;
  direction: Direction;
  voucherNumber: string;
  billNo: string;
  billDate: string;
  dueDate: string;
  currency: string;
  amountMinor: string;
  allocatedMinor: string;
  outstandingMinor: string;
  status: BillStatus;
};
export type Paging = { limit: number; offset: number };
export type BillFilters = {
  branchId?: string;
  partyId?: string;
  direction?: Direction;
  status?: BillStatus | "all";
};

export const listBills = (p: BillFilters & Paging) =>
  apiFetch<ListResult<Bill>>(`/accounting/bills${buildQueryString(p)}`);

export type Settlement = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherDate: string;
  partyId: string;
  partyCode: string;
  partyName: string;
  direction: Direction;
  currency: string;
  amountMinor: string;
  appliedMinor: string;
  unappliedMinor: string;
};
export const payAdvance = (body: {
  partyId: string;
  sectionCode: string;
  date: string;
  amountMinor: string;
  moneyLedgerId: string;
  idempotencyKey: string;
}) =>
  apiFetch<{ number: string }>("/accounting/advances/payment", {
    method: "POST",
    body,
  });
export const refundAdvance = (body: {
  voucherId: string;
  lineNo: number;
  date: string;
  amountMinor: string;
  moneyLedgerId: string;
  reference?: string;
  idempotencyKey: string;
}) =>
  apiFetch<{ number: string }>("/accounting/advances/refund", {
    method: "POST",
    body,
  });
export type SettlementShow = "unapplied" | "applied" | "all";
export const listSettlements = (
  p: {
    partyId?: string;
    direction?: Direction;
    branchId?: string;
    show?: SettlementShow;
    advances?: "true";
  } & Paging,
) =>
  apiFetch<ListResult<Settlement>>(
    `/accounting/settlements${buildQueryString(p)}`,
  );

export type AllocationResult = {
  allocations: Array<{ id: string; amountMinor: string }>;
  remainderMinor?: string;
  replayed: boolean;
};
export type BillAllocation = {
  id: string;
  settlementVoucherId: string;
  settlementVoucherNumber: string;
  amountMinor: string;
  currency: string;
  allocatedOn: string;
  createdAt: string;
  reversedAt: string | null;
  undoable: boolean;
};
export const listBillAllocations = (billId: string) =>
  apiFetch<{ billId: string; allocations: BillAllocation[] }>(
    `/accounting/bills/${billId}/allocations`,
  ).then((r) => r.allocations);
export const reverseAllocation = (id: string, idempotencyKey: string) =>
  apiFetch<{ replayed: boolean }>(`/accounting/allocations/${id}/reverse`, {
    method: "POST",
    body: { idempotencyKey },
  });
export const allocateBill = (
  billId: string,
  b: {
    settlementVoucherId: string;
    settlementLineNo: number;
    amountMinor: string;
    idempotencyKey: string;
  },
) =>
  apiFetch<AllocationResult>(`/accounting/bills/${billId}/allocate`, {
    method: "POST",
    body: b,
  });
export const autoAllocate = (b: {
  settlementVoucherId: string;
  settlementLineNo: number;
  idempotencyKey: string;
}) =>
  apiFetch<AllocationResult>("/accounting/settlements/auto-allocate", {
    method: "POST",
    body: b,
  });

export type AgeingReport = {
  direction: Direction;
  asOf: string;
  buckets: string[];
  currency: string | null;
  rows: Array<{
    partyId: string;
    partyCode: string;
    partyName: string;
    bucketsMinor: string[];
    totalMinor: string;
  }>;
  totalsMinor: string[];
  totalMinor: string;
};
export const getAgeing = (p: {
  direction: Direction;
  asOf?: string;
  edges?: string;
  partyId?: string;
  branchId?: string;
}) =>
  apiFetch<AgeingReport>(`/accounting/reports/ageing${buildQueryString(p)}`);

export const settleBill = (
  billId: string,
  body: {
    date: string;
    amountMinor: string;
    moneyLedgerId: string;
    reference?: string;
    idempotencyKey: string;
  },
) =>
  apiFetch<{ number: string }>(`/accounting/bills/${billId}/settle`, {
    method: "POST",
    body,
  });

export const writeOffBill = (
  billId: string,
  body: {
    date: string;
    amountMinor: string;
    narration?: string;
    idempotencyKey: string;
  },
) =>
  apiFetch<{ id: string }>(`/accounting/bills/${billId}/write-off`, {
    method: "POST",
    body,
  });
