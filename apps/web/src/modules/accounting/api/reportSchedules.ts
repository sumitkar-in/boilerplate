import { apiFetch } from "../../../core/api-client";

export const SCHEDULABLE = [
  "trial-balance",
  "profit-loss",
  "cash-flow-statement",
  "day-book",
  "balance-sheet",
  "ageing",
] as const;
export const FREQUENCIES = ["daily", "weekly", "monthly"] as const;
export const FORMATS = ["pdf", "xlsx", "csv"] as const;

export type ReportSchedule = {
  id: string;
  resource: string;
  frequency: string;
  format: string;
  lastError: string | null;
};

const BASE = "/accounting/report-schedules";
export const listReportSchedules = () => apiFetch<ReportSchedule[]>(BASE);
export const saveReportSchedule = (body: object) =>
  apiFetch(BASE, { method: "PUT", body });
export const removeReportSchedule = (id: string) =>
  apiFetch(`${BASE}/${id}`, { method: "DELETE" });
