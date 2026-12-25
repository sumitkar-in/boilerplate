import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type {
  HrEmployeeType,
  HrHistoryEvent,
  HrEmploymentStatus,
  HrWorkTime,
  HrIdentifierKind,
  HrPayrollStatus,
} from "@boilerplate/contracts";
import { apiDownload, apiFetch } from "../../../core/api-client";

export type ListResult<T> = { rows: T[]; total: number };

export type HrProfile = {
  id: string;
  employeeId: string;
  employeeCode: string;
  name: string;
  type: HrEmployeeType;
  workTime: HrWorkTime;
  status: HrEmploymentStatus;
  designation: string | null;
  branchId: string | null;
  jobRoleId: string | null;
  businessUnitId: string | null;
  costCentreId: string | null;
  joiningDate: string;
  probationEndDate: string | null;
  confirmationDate: string | null;
  leavingDate: string | null;
  isActive: boolean;
};
export type HrMaster = {
  id: string;
  name: string;
  isActive: boolean;
  level?: number;
};
export type HrMasterKind =
  "designations" | "grades" | "job-roles" | "business-units";
export type HrIdentifier = { kind: HrIdentifierKind; value: string };
export type HrHistory = {
  id: string;
  event: HrHistoryEvent;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  eventDate: string;
  remarks: string | null;
};
export type HrStint = {
  id: string;
  joinedOn: string;
  leftOn: string | null;
  leaveReason: string | null;
};
export type HrPayrollEntry = {
  id: string;
  status: HrPayrollStatus;
  effectiveMonth: string;
  remarks: string | null;
};
export type HrRule = {
  id: string;
  kind: "format" | "threshold";
  key: string;
  effectiveFrom: string;
  verified: boolean;
  source: string | null;
};
export type EmployeeOption = { id: string; name: string; email: string };
export type HrFilters = {
  type?: string;
  workTime?: string;
  status?: string;
  branch?: string;
  company?: string;
  joinedFrom?: string;
  joinedTo?: string;
};
type CsvJob = {
  state: string;
  error: string | null;
  result: { created: number; skipped: number } | null;
};

/** The server's largest page: a picker reads everything in one request. */
const PICKER_PAGE = 500;
const POLL_MS = 1000;
const POLL_TIMEOUT_MS = 120_000;

export const listProfiles = (q: ServerTableQuery, f: HrFilters = {}) =>
  apiFetch<ListResult<HrProfile>>(
    `/people/profiles${buildQueryString({ ...q, ...f })}`,
  );
export const getProfile = (employeeId: string) =>
  apiFetch<HrProfile>(`/people/profiles/${employeeId}`);
export const createProfile = (body: object) =>
  apiFetch<HrProfile>("/people/profiles", { method: "POST", body });
export const updateProfile = (employeeId: string, body: object) =>
  apiFetch<HrProfile>(`/people/profiles/${employeeId}`, {
    method: "PATCH",
    body,
  });
export const confirmProfile = (employeeId: string, body: object) =>
  apiFetch<HrProfile>(`/people/profiles/${employeeId}/confirm`, {
    method: "POST",
    body,
  });
export const getIdentifiers = (employeeId: string) =>
  apiFetch<HrIdentifier[]>(`/people/profiles/${employeeId}/identifiers`);
export const setIdentifier = (
  employeeId: string,
  body: { kind: HrIdentifierKind; value: string },
) =>
  apiFetch<{ warnings: Array<{ message: string }>; pending: boolean }>(
    `/people/profiles/${employeeId}/identifiers`,
    { method: "PUT", body },
  );
export const getStints = (employeeId: string) =>
  apiFetch<HrStint[]>(`/people/profiles/${employeeId}/stints`);
export const rejoin = (employeeId: string, body: object) =>
  apiFetch<HrProfile>(`/people/profiles/${employeeId}/rejoin`, {
    method: "POST",
    body,
  });
export const getHistory = (employeeId: string) =>
  apiFetch<HrHistory[]>(`/people/profiles/${employeeId}/history`);
export const getPayrollStatus = (employeeId: string) =>
  apiFetch<HrPayrollEntry[]>(`/people/profiles/${employeeId}/payroll-status`);
export const addPayrollStatus = (employeeId: string, body: object) =>
  apiFetch<HrPayrollEntry>(`/people/profiles/${employeeId}/payroll-status`, {
    method: "POST",
    body,
  });
export const listMasters = (kind: HrMasterKind, q: ServerTableQuery) =>
  apiFetch<ListResult<HrMaster>>(`/people/${kind}${buildQueryString(q)}`);
export const saveMaster = (
  kind: HrMasterKind,
  id: string | null,
  body: object,
) =>
  id
    ? apiFetch<HrMaster>(`/people/${kind}/${id}`, { method: "PATCH", body })
    : apiFetch<HrMaster>(`/people/${kind}`, { method: "POST", body });
/** Everything selectable, for a form's dropdown. */
export const activeMasters = (kind: HrMasterKind) =>
  listMasters(kind, { limit: PICKER_PAGE, offset: 0 }).then((r) =>
    r.rows.filter((row) => row.isActive),
  );
export const listRules = () => apiFetch<HrRule[]>("/people/rules");
export const allEmployees = () =>
  apiFetch<ListResult<EmployeeOption>>(
    `/employees${buildQueryString({ limit: PICKER_PAGE })}`,
  ).then((r) => r.rows);

async function waitForJob(jobId: string): Promise<CsvJob> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  for (;;) {
    const job = await apiFetch<CsvJob>(`/people/jobs/${jobId}`);
    if (job.state === "completed") return job;
    if (job.state === "failed") throw new Error(job.error ?? "Job failed");
    if (Date.now() > deadline) throw new Error("Timed out");
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}
export async function exportProfilesCsv(filter: HrFilters): Promise<Blob> {
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/people/profiles/export",
    {
      method: "POST",
      body: {
        status: filter.status || undefined,
        type: filter.type || undefined,
        workTime: filter.workTime || undefined,
        branch: filter.branch || undefined,
        company: filter.company || undefined,
      },
    },
  );
  await waitForJob(jobId);
  return apiDownload(`/people/jobs/${jobId}/download`);
}
export async function importProfilesCsv(csv: string) {
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/people/profiles/import",
    {
      method: "POST",
      body: { csv },
    },
  );
  return (await waitForJob(jobId)).result;
}
