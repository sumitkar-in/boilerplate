import type { StatementSection } from "@boilerplate/contracts";
import type {
  LockRequestKind,
  LockRequestStatus,
} from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type Nature = "asset" | "liability" | "equity" | "income" | "expense";
export type ChartLedger = {
  id: string;
  name: string;
  code: string;
  nature: Nature;
  groupId: string;
  isContra: boolean;
  isSystem: boolean;
  isActive: boolean;
  description: string | null;
  gstApplicable: boolean;
  tdsApplicable: boolean;
  requiresCostCentre: boolean;
  requiresBranch: boolean;
  defaultCostCentreId: string | null;
};
export type ChartNode = {
  id: string;
  name: string;
  nature: Nature;
  parentId: string | null;
  sortOrder?: number;
  schedule?: string | null;
  statementSection?: StatementSection | null;
  children: ChartNode[];
  ledgers: ChartLedger[];
};
export type SeedResult = {
  template: string;
  verified: boolean;
  groupsCreated: number;
  ledgersCreated: number;
};

export const getChartTree = () =>
  apiFetch<ChartNode[]>("/accounting/chart/tree");
export const orderGroups = (ids: string[]) =>
  apiFetch<{ ids: string[] }>("/accounting/groups/order", {
    method: "PUT",
    body: { ids },
  });
export type ChartBalances = {
  currency: string | null;
  from: string;
  rows: Array<{ ledgerId: string; openingMinor: string; balanceMinor: string }>;
};
export const getChartBalances = () =>
  apiFetch<ChartBalances>("/accounting/chart/balances");
export const seedDefaultChart = () =>
  apiFetch<SeedResult>("/accounting/chart/seed-default", { method: "POST" });

export type ListResult<T> = {
  rows: T[];
  total: number;
  limit: number;
  offset: number;
};
export type ListParams = {
  search?: string;
  filters?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  limit?: number;
  offset?: number;
};
export type VoucherType = {
  id: string;
  code: string;
  name: string;
  kind: string;
  isSystem: boolean;
  isActive: boolean;
};
export type Series = {
  id: string;
  voucherTypeId: string;
  code: string;
  name: string;
  prefixTemplate: string;
  padding: number;
  resetPolicy: string;
  fiscalYearStartMonth: number;
  isDefault: boolean;
  isActive: boolean;
};
export type SeriesPreview = {
  seriesId: string;
  periodKey: string;
  next: string;
};

export const listVoucherTypes = (p: ListParams = {}) =>
  apiFetch<ListResult<VoucherType>>(
    `/accounting/voucher-types${buildQueryString(p)}`,
  );
export const listSeries = (p: ListParams = {}) =>
  apiFetch<ListResult<Series>>(`/accounting/series${buildQueryString(p)}`);
export const seedVoucherTypes = () =>
  apiFetch<{ typesCreated: number; seriesCreated: number }>(
    "/accounting/voucher-types/seed-default",
    {
      method: "POST",
    },
  );
export const previewSeries = (id: string, date: string) =>
  apiFetch<SeriesPreview>(
    `/accounting/series/${id}/preview?date=${encodeURIComponent(date)}`,
  );

export type LockLogRow = {
  id: string;
  previousLockedThrough: string | null;
  lockedThrough: string | null;
  reason: string;
  createdAt: string;
};
export type LockedRange = {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  lockedAt: string;
  unlockedAt: string | null;
  unlockReason: string | null;
};
export type LockRequest = {
  id: string;
  kind: LockRequestKind;
  status: LockRequestStatus;
  lockedThrough: string | null;
  fromDate: string | null;
  toDate: string | null;
  rangeId: string | null;
  reason: string;
  requestedAt: string;
  decisionNote: string | null;
  mine: boolean;
  canDecide: boolean;
  canCancel: boolean;
};
/** Returned instead of the change when a second person has to approve it. */
export type PendingChange = { pendingRequestId: string };
export const isPending = (result: object): result is PendingChange =>
  "pendingRequestId" in result;
export type PeriodsState = {
  lockedThrough: string | null;
  baseCurrency: string | null;
  approvalRequired: boolean;
  requests: LockRequest[];
  history: LockLogRow[];
  ranges: LockedRange[];
};

export const getPeriods = () => apiFetch<PeriodsState>("/accounting/periods");
export const setPeriodLock = (lockedThrough: string | null, reason: string) =>
  apiFetch<{ lockedThrough: string | null } | PendingChange>(
    "/accounting/periods/lock",
    {
      method: "PUT",
      body: { lockedThrough, reason },
    },
  );
export const lockPeriodRange = (from: string, to: string, reason: string) =>
  apiFetch<LockedRange | PendingChange>("/accounting/periods/ranges", {
    method: "POST",
    body: { from, to, reason },
  });
export const unlockPeriodRange = (id: string, reason: string) =>
  apiFetch<LockedRange | PendingChange>(
    `/accounting/periods/ranges/${id}/unlock`,
    {
      method: "POST",
      body: { reason },
    },
  );
export const setLockApproval = (required: boolean, reason = "") =>
  apiFetch<{ required: boolean } | PendingChange>(
    "/accounting/periods/approval",
    { method: "PUT", body: { required, reason } },
  );
export const approveLockRequest = (id: string) =>
  apiFetch<unknown>(`/accounting/periods/requests/${id}/approve`, {
    method: "POST",
  });
export const rejectLockRequest = (id: string, note: string) =>
  apiFetch<unknown>(`/accounting/periods/requests/${id}/reject`, {
    method: "POST",
    body: { note },
  });
export const cancelLockRequest = (id: string) =>
  apiFetch<unknown>(`/accounting/periods/requests/${id}/cancel`, {
    method: "POST",
  });
export const setBaseCurrency = (currency: string) =>
  apiFetch<{ baseCurrency: string }>("/accounting/settings/base-currency", {
    method: "PUT",
    body: { currency },
  });

export type Bal = { minor: string; side: "Dr" | "Cr" | "" };
export type DayBookRow = {
  id: string;
  number: string;
  voucherDate: string;
  voucherTypeCode: string;
  voucherTypeName: string;
  narration: string;
  currency: string;
  totalMinor: string;
  reversalOfId: string | null;
  branchId: string | null;
};
export type DayBookGroup = {
  key: string;
  count: number;
  totalMinor: string;
};
export type DayBook = {
  groups?: DayBookGroup[];
  currency: string | null;
  rows: DayBookRow[];
  total: number;
  limit: number;
  offset: number;
  rangeTotalMinor: string;
};
export type LedgerLine = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherDate: string;
  narration: string;
  reference: string | null;
  /** The other ledgers on the voucher. */
  counter: string | null;
  reversed: boolean;
  debitMinor: string;
  creditMinor: string;
  balance: Bal;
};
export type LedgerFilters = {
  kind?: string;
  find?: string;
  side?: "debit" | "credit";
  reversed?: "hide";
};
export type LedgerReport = {
  currency: string | null;
  ledger: { id: string; code: string; name: string };
  opening: Bal;
  closing: Bal;
  periodDebitMinor: string;
  periodCreditMinor: string;
  matchedDebitMinor: string;
  matchedCreditMinor: string;
  previous: { debitMinor: string; creditMinor: string } | null;
  rows: LedgerLine[];
  total: number;
  limit: number;
  offset: number;
};
export type TrialRow = {
  ledgerId: string;
  code: string;
  name: string;
  groupName: string;
  openingDebitMinor: string;
  openingCreditMinor: string;
  debitMinor: string;
  creditMinor: string;
  closingDebitMinor: string;
  closingCreditMinor: string;
  previousDebitMinor?: string;
  previousCreditMinor?: string;
};
export type TrialBalance = {
  currency: string | null;
  rows: TrialRow[];
  totals: Omit<TrialRow, "ledgerId" | "code" | "name" | "groupName">;
  balanced: boolean;
  mayNotBalance: boolean;
  groups: Array<
    Omit<TrialRow, "ledgerId" | "code" | "name" | "groupName"> & {
      name: string;
    }
  >;
};

const qs = (p: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(p))
    if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};
export type Range = { from?: string; to?: string; branchId?: string };
export const getDayBook = (
  p: Range & {
    kind?: string;
    groupBy?: string;
    limit?: number;
    offset?: number;
  },
) => apiFetch<DayBook>(`/accounting/reports/day-book${qs(p)}`);
export const getLedgerReport = (
  p: Range &
    LedgerFilters & {
      ledgerId: string;
      costCentreId?: string;
      limit?: number;
      offset?: number;
    },
) => apiFetch<LedgerReport>(`/accounting/reports/ledger${qs(p)}`);
export type TrialOptions = {
  costCentreId?: string;
  includeZero?: string;
  compare?: string;
};
export const getTrialBalance = (p: Range & TrialOptions) =>
  apiFetch<TrialBalance>(`/accounting/reports/trial-balance${qs(p)}`);
export const listBookLedgers = (kind: "cash" | "bank") =>
  apiFetch<{
    rows: Array<{
      id: string;
      code: string;
      name: string;
      balanceMinor: string | null;
    }>;
  }>(`/accounting/reports/books?kind=${kind}`);

export const listLedgerOptions = () =>
  apiFetch<{ rows: Array<{ id: string; code: string; name: string }> }>(
    "/accounting/ledgers?limit=500&sortBy=code",
  );

export type YearCloseStatus = "pending" | "closed" | "cancelled" | "reopened";
export type YearClose = {
  id: string;
  yearStart: string;
  yearEnd: string;
  status: YearCloseStatus;
  requestedAt: string;
  decidedAt: string | null;
  reopenedAt: string | null;
  reopenReason: string | null;
};
export type YearCloseState = { startMonth: number; closes: YearClose[] };
export type YearClosePreview = {
  yearEnd: string;
  profitMinor: string;
  branches: number;
  blockers: { drafts: number; paymentBatches: number; recurring: number };
  warnings: { unreconciledLines: number; openingDifferenceMinor: string };
};
export type FiscalYear = { start: string; end: string; status: string };
export const getFiscalYears = () =>
  apiFetch<FiscalYear[]>("/accounting/year-close/years");
export const getYearCloses = () =>
  apiFetch<YearCloseState>("/accounting/year-close");
export const previewYearClose = (yearEnd: string) =>
  apiFetch<YearClosePreview>(
    `/accounting/year-close/preview?yearEnd=${encodeURIComponent(yearEnd)}`,
  );
export const setFiscalStartMonth = (startMonth: number) =>
  apiFetch<{ startMonth: number }>("/accounting/year-close/start-month", {
    method: "PUT",
    body: { startMonth },
  });
export const requestYearClose = (yearEnd: string) =>
  apiFetch<YearClose>("/accounting/year-close", {
    method: "POST",
    body: { yearEnd },
  });
export const approveYearClose = (id: string) =>
  apiFetch<unknown>(`/accounting/year-close/${id}/approve`, { method: "POST" });
export const cancelYearClose = (id: string) =>
  apiFetch<unknown>(`/accounting/year-close/${id}/cancel`, { method: "POST" });
export const reopenYearClose = (id: string, reason: string) =>
  apiFetch<unknown>(`/accounting/year-close/${id}/reopen`, {
    method: "POST",
    body: { reason },
  });

export type DailyRow = {
  date: string;
  openingMinor: string;
  receivedMinor: string;
  paidMinor: string;
  closingMinor: string;
};
export const getDailyBook = (p: {
  ledgerId: string;
  from: string;
  to: string;
  branchId?: string;
}) =>
  apiFetch<{ rows: DailyRow[] }>(
    `/accounting/reports/books/daily${buildQueryString(p)}`,
  );
export const getEntryReport = (
  kind: "expense" | "income",
  p: { from?: string; to?: string },
) =>
  apiFetch<{
    rows: Array<{
      ledgerId: string;
      name: string;
      count: number;
      totalMinor: string;
    }>;
  }>(`/accounting/${kind}-entries/report${qs(p)}`);
