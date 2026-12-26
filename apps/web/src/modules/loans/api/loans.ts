import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  LoanAccountStatus,
  LoanEventType,
  LoanProductKind,
} from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type ListResult<T> = { rows: T[]; total: number };

export type LoanProduct = {
  id: string;
  code: string;
  name: string;
  kind: LoanProductKind;
  method: string;
  dayCount: string;
  principalLedgerId: string | null;
  interestLedgerId: string | null;
  accruedLedgerId: string | null;
  settlementLedgerId: string | null;
  isActive: boolean;
  requiresApproval?: boolean;
  maxPrincipalMinor?: string | null;
  maxPrincipalCurrency?: string | null;
  maxOpenPerEmployee?: number | null;
};
export type LoanAccount = {
  id: string;
  accountNo: string;
  productId: string;
  partyRef: string;
  counterpartyType?: string;
  employeeId?: string | null;
  principalMinor: string;
  currency: string;
  rateBp: number;
  termMonths: number;
  startDate: string;
  status: LoanAccountStatus;
  approvalStatus?: string | null;
  outstandingMinor: string;
  accruedMinor: string;
};
export type ScheduleLine = {
  id: string;
  seq: number;
  dueDate: string;
  principalMinor: string;
  interestMinor: string;
  balanceMinor: string;
  paidPrincipalMinor: string;
  paidInterestMinor: string;
};
export type LoanEvent = {
  id: string;
  type: LoanEventType;
  eventDate: string;
  principalMinor: string;
  interestMinor: string;
  penaltyMinor: string;
  currency: string;
};
export type Ledger = { id: string; code: string; name: string };

const page = (q: ServerTableQuery) => buildQueryString(q);
/** The server's largest page: a picker reads everything in one request. */
const PICKER_PAGE = 500;

export const listAccounts = (q: ServerTableQuery) =>
  apiFetch<ListResult<LoanAccount>>(`/loans/accounts${page(q)}`);
export const getAccount = (id: string) =>
  apiFetch<LoanAccount>(`/loans/accounts/${id}`);
export const createAccount = (body: object) =>
  apiFetch<LoanAccount>("/loans/accounts", { method: "POST", body });
export const getSchedule = (id: string) =>
  apiFetch<ScheduleLine[]>(`/loans/accounts/${id}/schedule`);
export const getEvents = (id: string) =>
  apiFetch<LoanEvent[]>(`/loans/accounts/${id}/events`);

export type AccountAction = "disburse" | "repay" | "prepay";
export const actOnAccount = (
  id: string,
  action: AccountAction,
  body: { date: string; amountMinor?: string; idempotencyKey: string },
) =>
  apiFetch<unknown>(`/loans/accounts/${id}/${action}`, {
    method: "POST",
    body,
  });
export const accrueInterest = (periodEnd: string, idempotencyKey: string) =>
  apiFetch<{ accounts: number; totalMinor: string }>("/loans/accrue", {
    method: "POST",
    body: { periodEnd, idempotencyKey },
  });

export const listProducts = (q: ServerTableQuery) =>
  apiFetch<ListResult<LoanProduct>>(`/loans/products${page(q)}`);
export const allProducts = () =>
  apiFetch<ListResult<LoanProduct>>(
    `/loans/products${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);
export const saveProduct = (id: string | null, body: object) =>
  id
    ? apiFetch<LoanProduct>(`/loans/products/${id}`, { method: "PATCH", body })
    : apiFetch<LoanProduct>("/loans/products", { method: "POST", body });
export const allLedgers = () =>
  apiFetch<ListResult<Ledger>>(
    `/accounting/ledgers${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);

export const statementFile = (id: string) =>
  apiDownload(`/loans/accounts/${id}/statement`);
export const closureLetterFile = (id: string) =>
  apiDownload(`/loans/accounts/${id}/closure-letter`);
export type LoanReport = {
  totals: {
    kind: string;
    status: string;
    currency: string;
    loans: number;
    principalMinor: string;
    outstandingMinor: string;
  }[];
  overdue: { kind: string; currency: string; amountMinor: string }[];
};
export const loanReport = () => apiFetch<LoanReport>("/loans/report");
export const waitingLoans = () =>
  apiFetch<{ rows: { id: string; subjectId: string; title: string }[] }>(
    "/approvals/inbox?subject=loans.account&limit=100",
  );
export const decideLoan = (requestId: string, decision: "approve" | "reject") =>
  apiFetch(`/approvals/requests/${requestId}/${decision}`, {
    method: "POST",
    body: {},
  });
