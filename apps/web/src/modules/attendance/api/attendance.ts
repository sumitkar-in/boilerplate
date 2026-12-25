import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type Segment = { start: number; end: number };
export type Shift = {
  id: string;
  name: string;
  segments: Segment[];
  fullDayMinutes: number;
  halfDayMinutes: number;
  isFlexible: boolean;
};
export type Assignment = {
  id: string;
  shiftId: string;
  targetType: string;
  targetId: string | null;
  fromDate: string;
  toDate: string | null;
};
export type Named = { id: string; name: string };

export const listShifts = () => apiFetch<Shift[]>("/attendance/shifts");
export const addShift = (body: object) =>
  apiFetch<Shift>("/attendance/shifts", { method: "POST", body });
export const listAssignments = () =>
  apiFetch<Assignment[]>("/attendance/shift-assignments");
export const assignShift = (body: object) =>
  apiFetch<Assignment>("/attendance/shift-assignments", {
    method: "POST",
    body,
  });
export const removeAssignment = (id: string) =>
  apiFetch<unknown>(`/attendance/shift-assignments/${id}`, {
    method: "DELETE",
  });

// The most one page of a lookup returns.
const LOOKUP_LIMIT = 200;
const rows = (path: string) =>
  apiFetch<{ rows: Named[] }>(
    `${path}${buildQueryString({ limit: LOOKUP_LIMIT })}`,
  ).then((r) => r.rows);

/** Everything a shift can be assigned to. A lookup that is not allowed or not enabled is left out. */
export async function assignmentTargets() {
  const [employee, department, branch] = await Promise.all(
    ["/employees", "/departments", "/org/branches"].map((path) =>
      rows(path).catch(() => [] as Named[]),
    ),
  );
  return { employee, department, branch };
}
