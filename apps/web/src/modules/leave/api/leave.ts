import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { LeaveRequestStatus } from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type LeaveRequest = {
  id: string;
  employeeName: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  units: number;
  status: LeaveRequestStatus;
  reason: string | null;
};
export type LeaveType = { id: string; name: string; isPaid: boolean };
export type LeaveBalance = {
  leaveTypeId: string;
  name: string;
  pending: number;
  available: number;
};
export type Holiday = {
  id: string;
  holidayDate: string;
  name: string;
  isOptional: boolean;
};
export type RequestScope = "me" | "team" | "all";
export type Decision = "approve" | "reject" | "cancel";
export type PendingApproval = {
  id: string;
  subjectId: string;
  title: string;
  createdAt: string;
};

const REQUEST_PATHS: Record<RequestScope, string> = {
  me: "/leave/me/requests",
  team: "/leave/team/requests",
  all: "/leave/requests",
};

export const listRequests = (scope: RequestScope, q: ServerTableQuery) =>
  apiFetch<{ rows: LeaveRequest[]; total: number }>(
    `${REQUEST_PATHS[scope]}${buildQueryString(q)}`,
  );
export const applyLeave = (body: object) =>
  apiFetch<LeaveRequest>("/leave/me/requests", { method: "POST", body });
export const decide = (id: string, decision: Decision) =>
  apiFetch<LeaveRequest>(`/leave/requests/${id}/${decision}`, {
    method: "POST",
    body: {},
  });
export const myBalances = () => apiFetch<LeaveBalance[]>("/leave/me/balances");
export const listTypes = () => apiFetch<LeaveType[]>("/leave/types");
export const listHolidays = () => apiFetch<Holiday[]>("/leave/holidays");
export const addType = (body: object) =>
  apiFetch<LeaveType>("/leave/types", { method: "POST", body });
export const addHoliday = (body: object) =>
  apiFetch<Holiday>("/leave/holidays", { method: "POST", body });
export const removeHoliday = (id: string) =>
  apiFetch<{ ok: true }>(`/leave/holidays/${id}`, { method: "DELETE" });
export const allocate = (body: object) =>
  apiFetch<unknown>("/leave/allocations", { method: "POST", body });
export const allEmployees = () =>
  apiFetch<{ rows: { id: string; name: string }[] }>(
    "/employees?limit=500&sortBy=name",
  ).then((r) => r.rows);
export const listPending = (subject: string, q: ServerTableQuery) =>
  apiFetch<{ rows: PendingApproval[]; total: number }>(
    `/approvals/inbox${buildQueryString({ ...q, subject })}`,
  );
export const decidePending = (id: string, decision: "approve" | "reject") =>
  apiFetch<unknown>(`/approvals/requests/${id}/${decision}`, {
    method: "POST",
    body: {},
  });
export const addPolicy = ({ leaveTypeId, ...body }: Record<string, unknown>) =>
  apiFetch<unknown>(`/leave/types/${String(leaveTypeId)}/policies`, {
    method: "POST",
    body,
  });
export const encash = (body: object) =>
  apiFetch<unknown>("/leave/encashments", { method: "POST", body });
export const claimCompOff = (body: object) =>
  apiFetch<unknown>("/leave/me/comp-offs", { method: "POST", body });
export const seedTypes = () =>
  apiFetch<{ added: number }>("/leave/types/seed-default", {
    method: "POST",
    body: {},
  });

export type AwayEntry = {
  id: string;
  employeeName: string;
  fromDate: string;
  toDate: string;
  status: LeaveRequestStatus;
};
export const teamCalendar = (from: string, to: string) =>
  apiFetch<{ leave: AwayEntry[]; holidays: Holiday[] }>(
    `/leave/team/calendar?from=${from}&to=${to}`,
  );

export type BalanceRow = {
  employeeId: string;
  employeeName: string;
  leaveType: string;
  granted: number;
  carried: number;
  taken: number;
  encashed: number;
  lapsed: number;
  balance: number;
};
export const balanceReport = (year: number, q: ServerTableQuery) =>
  apiFetch<{ rows: BalanceRow[]; total: number }>(
    `/leave/reports/balances${buildQueryString({ ...q, year })}`,
  );

export type OptionalHolidays = {
  quota: number;
  used: number;
  open: Holiday[];
  claims: Array<{
    id: string;
    name: string;
    holidayDate: string;
    status: "pending" | "approved" | "rejected" | "withdrawn";
  }>;
};
export const optionalHolidays = () =>
  apiFetch<OptionalHolidays>("/leave/me/optional-holidays");
export const claimHoliday = (id: string) =>
  apiFetch<unknown>(`/leave/me/optional-holidays/${id}/claim`, {
    method: "POST",
    body: {},
  });
export const withdrawHoliday = (id: string) =>
  apiFetch<unknown>(`/leave/me/holiday-claims/${id}/withdraw`, {
    method: "POST",
    body: {},
  });
export const leaveSettings = () =>
  apiFetch<{ optionalHolidayQuota: number }>("/leave/settings");
export const saveLeaveSettings = (body: object) =>
  apiFetch<unknown>("/leave/settings", { method: "PUT", body });

export type Away = { name: string; fromDate: string; toDate: string };
export const conflicts = (ids: string[]) =>
  apiFetch<Record<string, Away[]>>(
    `/leave/team/conflicts?ids=${ids.join(",")}`,
  );

const EXPORT_POLL_MS = 1000;
const EXPORT_CHECKS = 120;
export async function exportBalances(year: number): Promise<Blob> {
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/leave/reports/balances/export",
    { method: "POST", body: { year } },
  );
  for (let i = 0; i < EXPORT_CHECKS; i += 1) {
    const job = await apiFetch<{ state: string; error: string | null }>(
      `/leave/reports/jobs/${jobId}`,
    );
    if (job.state === "failed") throw new Error(job.error ?? "Export failed");
    if (job.state === "completed")
      return apiDownload(`/leave/reports/jobs/${jobId}/download`);
    await new Promise((done) => setTimeout(done, EXPORT_POLL_MS));
  }
  throw new Error("Export timed out");
}
