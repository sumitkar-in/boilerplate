import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type LineStatus = "unmatched" | "matched" | "all";
export type StatementLine = {
  id: string;
  lineDate: string;
  description: string;
  reference: string;
  amountMinor: string;
  matches: Array<{ voucherId: string; lineNo: number; number: string }>;
};
export type Candidate = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherDate: string;
  narration: string;
  amountMinor: string;
};
export type ReconciliationReport = {
  currency: string;
  asOf: string;
  hasStatement: boolean;
  statementThrough: string | null;
  statementMinor: string;
  bookMinor: string;
  unclearedMinor: string;
  unbookedMinor: string;
  differenceMinor: string;
  overLimit: boolean;
  uncleared: Array<{
    voucherId: string;
    lineNo: number;
    number: string;
    voucherDate: string;
    amountMinor: string;
  }>;
};
export type Statement = {
  id: string;
  fromDate: string;
  toDate: string;
  openingMinor: string;
  closingMinor: string;
};

const base = "/accounting/reconciliations";
/** The server's largest page. */
const MAX_PAGE = 500;

export const importStatement = (body: {
  bankAccountId: string;
  openingBalanceMinor: string;
  closingBalanceMinor: string;
  csv?: string;
  xlsx?: string;
}) =>
  apiFetch<{ jobId: string }>(`${base}/statements/import`, {
    method: "POST",
    body,
  });
export const listStatements = (bankAccountId: string) =>
  apiFetch<ListResult<Statement>>(
    `${base}/statements${buildQueryString({ bankAccountId, limit: 12 })}`,
  );
export const deleteStatement = (id: string) =>
  apiFetch<unknown>(`${base}/statements/${id}`, { method: "DELETE" });
export const listStatementLines = (p: {
  bankAccountId: string;
  status: LineStatus;
  limit: number;
  offset: number;
}) =>
  apiFetch<ListResult<StatementLine>>(`${base}/lines${buildQueryString(p)}`);
export const listCandidates = (
  bankAccountId: string,
  statementLineId: string,
) =>
  apiFetch<ListResult<Candidate>>(
    `${base}/candidates${buildQueryString({ bankAccountId, statementLineId, limit: MAX_PAGE })}`,
  ).then((r) => r.rows);
export const matchLine = (
  id: string,
  entries: Array<{ voucherId: string; lineNo: number }>,
  idempotencyKey: string,
) =>
  apiFetch<unknown>(`${base}/lines/${id}/match`, {
    method: "POST",
    body: { entries, idempotencyKey },
  });
export const unmatchLine = (id: string, idempotencyKey: string) =>
  apiFetch<unknown>(`${base}/lines/${id}/unmatch`, {
    method: "POST",
    body: { idempotencyKey },
  });
export const getReconciliation = (p: {
  bankAccountId: string;
  asOf?: string;
}) => apiFetch<ReconciliationReport>(`${base}/report${buildQueryString(p)}`);

export type Suggestion = {
  lineId: string;
  lineDate: string;
  description: string;
  amountMinor: string;
  sure: boolean;
  entries: Array<{
    voucherId: string;
    lineNo: number;
    number: string;
    date: string;
  }>;
};
export const setMatchWindow = (days: number) =>
  apiFetch("/accounting/settings/bank-matching", {
    method: "PUT",
    body: { days },
  });
export const listSuggestions = (bankAccountId: string) =>
  apiFetch<{ rows: Suggestion[]; windowDays: number }>(
    `${base}/suggestions${buildQueryString({ bankAccountId })}`,
  );
export const bookLine = (
  id: string,
  body: { ledgerId: string; narration?: string; idempotencyKey: string },
) =>
  apiFetch<{ number: string }>(`${base}/lines/${id}/voucher`, {
    method: "POST",
    body,
  });

export type DuplicateLine = {
  lineDate: string;
  amountMinor: string;
  reference: string;
  description: string;
  count: number;
};
export const listDuplicates = (bankAccountId: string) =>
  apiFetch<{ rows: DuplicateLine[] }>(
    `${base}/duplicates${buildQueryString({ bankAccountId })}`,
  );
