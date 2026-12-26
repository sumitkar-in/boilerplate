import type { ServerTableQuery } from "@boilerplate/ui-common";
import type { ServerPage } from "../../../core/components/ServerListPage";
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

export type Day = {
  employeeId: string;
  employeeName?: string;
  workDate: string;
  status: string;
  firstIn: string | null;
  lastOut: string | null;
  workedMinutes: number;
  lateMinutes: number;
  earlyMinutes: number;
  overtimeMinutes: number;
};
export type Punch = { id: string; punchedAt: string; source: string };

export const punchNow = (body: object = {}) =>
  apiFetch<Punch>("/attendance/me/punches", { method: "POST", body });
export const myPunches = () => apiFetch<Punch[]>("/attendance/me/punches");
/** Your own days: at most a month, so not paged. */
export const myDays = (from: string, to: string) =>
  apiFetch<Day[]>(`/attendance/me/days?from=${from}&to=${to}`);
export const recalculate = (from: string, to: string) =>
  apiFetch<{ days: number }>("/attendance/days/recalculate", {
    method: "POST",
    body: { from, to },
  });
export const startTracking = (trackingFrom: string) =>
  apiFetch<unknown>("/attendance/settings", {
    method: "PATCH",
    body: { trackingFrom },
  });
export const addPunch = (body: object) =>
  apiFetch<unknown>("/attendance/punches", { method: "POST", body });

export type AttendanceRequest = {
  id: string;
  kind: string;
  fromDate: string;
  toDate: string;
  status: string;
};
export const myRequests = () =>
  apiFetch<AttendanceRequest[]>("/attendance/me/requests");
export const applyRequest = (body: object) =>
  apiFetch<unknown>("/attendance/me/requests", { method: "POST", body });

export type Pending = { id: string; title: string };
export const pendingRequests = () =>
  apiFetch<{ rows: Pending[] }>(
    "/approvals/inbox?subject=attendance.request&limit=50",
  ).then((r) => r.rows);
export const decide = (id: string, decision: "approve" | "reject") =>
  apiFetch<unknown>(`/approvals/requests/${id}/${decision}`, {
    method: "POST",
    body: {},
  });

export const lockMonth = (
  month: string,
  acceptMissingPunches: boolean,
  acceptUnpaidOvertime: boolean,
) =>
  apiFetch<unknown>("/attendance/periods", {
    method: "POST",
    body: { month, acceptMissingPunches, acceptUnpaidOvertime },
  });

export type PlanDay = {
  employeeId: string;
  employeeName?: string;
  workDate: string;
  shiftId: string | null;
  off: boolean;
};
export type Shortage = {
  date: string;
  shift: string;
  needed: number;
  planned: number;
};
export type Rotation = { id: string; name: string };

export const roster = (from: string, to: string, q: ServerTableQuery) =>
  apiFetch<ServerPage<RosterRow>>(
    `/attendance/roster?from=${from}&to=${to}&${pageParams(q)}`,
  );
export const shortages = (from: string, to: string) =>
  apiFetch<Shortage[]>(`/attendance/roster/shortages?from=${from}&to=${to}`);
export const listRotations = () =>
  apiFetch<Rotation[]>("/attendance/rotations");
export const addRotation = (body: object) =>
  apiFetch<unknown>("/attendance/rotations", { method: "POST", body });
export const setRoster = (body: object) =>
  apiFetch<unknown>("/attendance/roster", { method: "POST", body });
export const generateRoster = (body: object) =>
  apiFetch<unknown>("/attendance/roster/generate", { method: "POST", body });
/** Colleagues to swap with; empty when the caller may not list people. */
export const colleagues = () => rows("/employees").catch(() => [] as Named[]);

export type TodayPerson = {
  employeeId: string;
  employeeName: string;
  state: "in" | "out" | "leave" | "not_in";
};
export type SummaryRow = {
  employeeId: string;
  employeeName: string;
  departmentId: string | null;
  present: number;
  halfDay: number;
  absent: number;
  leave: number;
  lateDays: number;
  overtimeMinutes: number;
};
export const today = () =>
  apiFetch<{ date: string; people: TodayPerson[] }>("/attendance/dashboard");
export const summary = (
  from: string,
  to: string,
  departmentId: string,
  q: ServerTableQuery,
) =>
  apiFetch<ServerPage<SummaryRow>>(
    `/attendance/reports/summary?from=${from}&to=${to}&${pageParams(q)}` +
      (departmentId ? `&departmentId=${departmentId}` : ""),
  );
export const departments = () =>
  rows("/departments").catch(() => [] as Named[]);

export const updateSettings = (body: object) =>
  apiFetch<unknown>("/attendance/settings", { method: "PATCH", body });
export const addGeofence = (body: object) =>
  apiFetch<unknown>("/attendance/geofences", { method: "POST", body });
export const punchCode = () =>
  apiFetch<{ code: string; validForSeconds: number; qr: string | null }>(
    "/attendance/punch-code",
  );
export const myConsent = () =>
  apiFetch<{ consented: boolean }>("/attendance/me/location-consent");
export const setConsent = (agree: boolean) =>
  apiFetch<unknown>("/attendance/me/location-consent", {
    method: agree ? "POST" : "DELETE",
    ...(agree && { body: {} }),
  });

export type CaptureRules = {
  allowedIps: string[];
  locationCapture: boolean;
  geofenceRequired: boolean;
  deviceCapture: boolean;
  duplicatePunchSeconds: number;
  locationRetentionDays: number;
  shortageAlertEmails: string[];
  shortageAlertDays: number;
};
export const captureRules = () =>
  apiFetch<CaptureRules>("/attendance/settings");

export type RosterRow = {
  employeeId: string;
  employeeName: string;
  days: PlanDay[];
};
/** Days of everyone, or of the caller's reporting line, a page at a time. */
export const dayPage = (
  scope: "team" | "all",
  from: string,
  to: string,
  q: ServerTableQuery,
) =>
  apiFetch<ServerPage<Day>>(
    `/attendance/${scope === "team" ? "team/" : ""}days?from=${from}&to=${to}&${pageParams(q)}`,
  );
const pageParams = ({ search, limit, offset }: ServerTableQuery) =>
  new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    ...(search && { search }),
  }).toString();

export type RosterDay = {
  date: string;
  off: boolean;
  shiftName: string | null;
  segments: { start: number; end: number }[];
};
export const punchHistory = (from: string, to: string) =>
  apiFetch<Punch[]>(`/attendance/me/punches?from=${from}&to=${to}`);
export const myRoster = (from: string, to: string) =>
  apiFetch<RosterDay[]>(`/attendance/me/roster?from=${from}&to=${to}`);
export type AuditPunch = {
  id: string;
  employeeName: string;
  punchedAt: string;
  source: string;
  note: string | null;
  enteredBy: string | null;
};
export type PeriodEvent = {
  id: string;
  month: string;
  action: "lock" | "reopen";
  reason: string | null;
  by: string | null;
  createdAt: string;
};
export const auditTrail = (from: string, to: string, q: ServerTableQuery) =>
  apiFetch<{ rows: AuditPunch[]; total: number; periods: PeriodEvent[] }>(
    `/attendance/reports/audit${buildQueryString({ ...q, from, to })}`,
  );
export const lockedMonths = () =>
  apiFetch<Array<{ month: string; lockedAt: string }>>("/attendance/periods");
export const reopenMonth = (month: string, reason: string) =>
  apiFetch(`/attendance/periods/${month}/reopen`, {
    method: "POST",
    body: { reason },
  });

export type FieldCheckin = {
  id: string;
  checkedAt: string;
  latitude: number;
  longitude: number;
  note: string | null;
};
export const myCheckins = () =>
  apiFetch<{
    blocked: "duty" | "off" | "consent" | null;
    rows: FieldCheckin[];
  }>("/attendance/me/field-checkins");
export const checkIn = (body: object) =>
  apiFetch("/attendance/me/field-checkins", { method: "POST", body });
export const checkinPage = (from: string, to: string, q: ServerTableQuery) =>
  apiFetch<ServerPage<FieldCheckin & { employeeName: string }>>(
    `/attendance/field-checkins${buildQueryString({ ...q, from, to })}`,
  );
