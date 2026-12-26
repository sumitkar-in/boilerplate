import type { HrExitKind } from "@boilerplate/contracts";
import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./people";

export type Exit = {
  id: string;
  employeeId: string;
  employeeName: string;
  kind: HrExitKind;
  reason: string;
  submittedOn: string;
  lastWorkingDay: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  shortfallDays: number;
  interview: string | null;
};
export type Clearance = {
  id: string;
  area: string;
  note: string | null;
  clearedAt: string | null;
};
export type ExitCount = { month: string; kind: HrExitKind; exits: number };

const post = <T>(path: string, body: object = {}) =>
  apiFetch<T>(path, { method: "POST", body });

export const listExits = (q: ServerTableQuery) =>
  apiFetch<ListResult<Exit>>(`/people/exits${buildQueryString(q)}`);
export const exitCounts = () => apiFetch<ExitCount[]>("/people/exit-report");
export const recordExit = (body: object) => post("/people/exits", body);
export const exitDetail = (id: string) =>
  apiFetch<Exit & { clearances: Clearance[] }>(`/people/exits/${id}`);
export const approveExit = (id: string, lastWorkingDay: string) =>
  post(`/people/exits/${id}/approve`, { lastWorkingDay });
export const rejectExit = (id: string) => post(`/people/exits/${id}/reject`);
export const clearArea = (id: string, clearanceId: string, note: string) =>
  post(`/people/exits/${id}/clearances/${clearanceId}`, { note });
export const saveInterview = (id: string, notes: string) =>
  apiFetch(`/people/exits/${id}/interview`, {
    method: "PUT",
    body: { notes },
  });
export const myResignations = () => apiFetch<Exit[]>("/people/me/resignation");
export const resign = (body: object) => post("/people/me/resignation", body);
export const withdrawResignation = () =>
  post("/people/me/resignation/withdraw");
export type ExitSettings = {
  noticeDays: number;
  exitClearanceAreas: string[];
};
export const exitSettings = () => apiFetch<ExitSettings>("/people/settings");
export const saveExitSettings = (body: ExitSettings) =>
  apiFetch("/people/settings", { method: "PUT", body });
