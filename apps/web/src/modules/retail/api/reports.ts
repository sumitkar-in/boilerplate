import { apiDownload, apiFetch } from "../../../core/api-client";

export const REPORT_GROUPS = {
  sales: ["day", "week", "month", "product", "category", "customer", "branch"],
  purchases: [
    "day",
    "week",
    "month",
    "product",
    "category",
    "supplier",
    "branch",
  ],
  payments: ["mode"],
  tax: ["rate"],
} as const;
export type ReportKind = keyof typeof REPORT_GROUPS;
export const MEASURES = [
  "documents",
  "quantity",
  "net",
  "tax",
  "total",
  "cost",
  "margin",
] as const;
export type ReportDefinition = {
  kind: ReportKind;
  /** Comma-separated, in order. */
  groupBy: string;
  measures?: string;
  match?: string;
  branchId?: string;
};
export type ReportQuery = ReportDefinition & { from: string; to: string };
export type ReportTable = {
  currency: string;
  columns: Array<{ key: string; type: "text" | "money" | "qty" | "int" }>;
  rows: Array<Record<string, string>>;
  totals: Record<string, string>;
};
export type ReportFormat = "csv" | "xlsx" | "pdf";
export type SavedReport = {
  id: string;
  name: string;
  definition: ReportDefinition;
};

const query = (q: object) =>
  new URLSearchParams(
    Object.entries(q).filter(([, v]) => v) as Array<[string, string]>,
  );

export const reportTable = (q: ReportQuery) =>
  apiFetch<ReportTable>(`/retail/reports/table?${query(q)}`);
export const reportBranches = () =>
  apiFetch<Array<{ id: string; name: string }>>("/retail/reports/branches");
export const savedReports = () =>
  apiFetch<SavedReport[]>("/retail/reports/saved");
export const saveReport = (name: string, definition: ReportDefinition) =>
  apiFetch("/retail/reports/saved", {
    method: "POST",
    body: JSON.stringify({ name, definition }),
  });
export const removeReport = (id: string) =>
  apiFetch(`/retail/reports/saved/${id}`, { method: "DELETE" });

export const FREQUENCIES = ["daily", "weekly", "monthly"] as const;
export type ReportSchedule = {
  id: string;
  reportId: string;
  reportName: string;
  frequency: (typeof FREQUENCIES)[number];
  format: ReportFormat;
  lastError: string | null;
};
export const reportSchedules = () =>
  apiFetch<ReportSchedule[]>("/retail/reports/schedules");
export const scheduleReport = (
  body: Pick<ReportSchedule, "reportId" | "frequency" | "format">,
) =>
  apiFetch("/retail/reports/schedules", {
    method: "POST",
    body: JSON.stringify(body),
  });
export const unscheduleReport = (id: string) =>
  apiFetch(`/retail/reports/schedules/${id}`, { method: "DELETE" });

export async function downloadReport(q: ReportQuery, format: ReportFormat) {
  const blob = await apiDownload(
    `/retail/reports/table/export?${query({ ...q, format })}`,
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${q.kind}-by-${q.groupBy.replace(/,/g, "-")}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}

export type Overview = {
  currency: string;
  todayMinor: string;
  monthMinor: string;
  monthBills: number;
  monthPurchasesMinor: string | null;
  branches: Array<{ id: string; name: string; monthMinor: string }>;
  top: Array<{ itemId: string; name: string; valueMinor: string }>;
};

export const retailOverview = (date: string) =>
  apiFetch<Overview>(`/retail/reports/dashboard?date=${date}`);
