import type { HrJobChangeKind } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type HrJobChange = {
  id: string;
  kind: HrJobChangeKind;
  effectiveDate: string;
  reason: string | null;
  changes: Record<string, string>;
  status: "pending" | "applied" | "cancelled";
};
export type HrSuspension = {
  id: string;
  fromDate: string;
  toDate: string | null;
  reason: string;
};
export type Named = { id: string; name: string };

const base = (employeeId: string) => `/people/profiles/${employeeId}`;

export const getJobChanges = (employeeId: string) =>
  apiFetch<HrJobChange[]>(`${base(employeeId)}/job-changes`);
export const addJobChange = (employeeId: string, body: object) =>
  apiFetch<HrJobChange>(`${base(employeeId)}/job-changes`, {
    method: "POST",
    body,
  });
export const cancelJobChange = (employeeId: string, id: string) =>
  apiFetch(`${base(employeeId)}/job-changes/${id}`, { method: "DELETE" });
export const getSuspensions = (employeeId: string) =>
  apiFetch<HrSuspension[]>(`${base(employeeId)}/suspensions`);
export const addSuspension = (employeeId: string, body: object) =>
  apiFetch(`${base(employeeId)}/suspensions`, { method: "POST", body });
export const endSuspension = (employeeId: string, id: string, toDate: string) =>
  apiFetch(`${base(employeeId)}/suspensions/${id}/end`, {
    method: "POST",
    body: { toDate },
  });
export const namedList = (
  path:
    | "/departments"
    | "/org/branches"
    | "/org/legal-entities"
    | "/accounting/cost-centres",
) =>
  apiFetch<{ rows: Named[] } | Named[]>(`${path}?limit=200`).then((r) =>
    Array.isArray(r) ? r : r.rows,
  );
