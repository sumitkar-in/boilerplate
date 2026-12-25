import { buildQueryString, type ServerTableQuery } from "@boilerplate/ui-common";
import type { VisitorStatus, VisitorSummary } from "@boilerplate/contracts";
import { apiFetch } from "../../../core/api-client";

export type Visitor = {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  company: string | null;
  purpose: string | null;
  hostEmployeeId: string | null;
  hostName: string | null;
  status: VisitorStatus;
  expectedAt: string | null;
  entryTime: string | null;
  exitTime: string | null;
  badgeNumber: string | null;
  vehicleNumber: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VisitorInput = {
  name: string;
  phone: string;
  email?: string | null;
  company?: string | null;
  purpose?: string | null;
  hostEmployeeId?: string | null;
  hostName?: string | null;
  vehicleNumber?: string | null;
  notes?: string | null;
  expectedAt?: string | null;
};

export type VisitAction = "check-in" | "check-out" | "cancel";

export type HostOption = { id: string; name: string };

/** The server's largest page: the host picker reads everyone in one request. */
const PICKER_PAGE = 500;

export const listVisitors = (query: ServerTableQuery) =>
  apiFetch<{ rows: Visitor[]; total: number }>(
    `/visitors${buildQueryString(query)}`,
  );

export const visitorSummary = (since: string) =>
  apiFetch<VisitorSummary>(`/visitors/summary${buildQueryString({ since })}`);

export const listHosts = () =>
  apiFetch<{ rows: HostOption[] }>(
    `/employees${buildQueryString({ limit: PICKER_PAGE, sortBy: "name" })}`,
  ).then((r) => r.rows);

export const saveVisitor = (id: string | null, body: VisitorInput) =>
  id
    ? apiFetch<Visitor>(`/visitors/${id}`, { method: "PATCH", body })
    : apiFetch<Visitor>("/visitors", { method: "POST", body });

export const moveVisit = (id: string, action: VisitAction) =>
  apiFetch<Visitor>(`/visitors/${id}/${action}`, { method: "POST", body: {} });

export const deleteVisitor = (id: string) =>
  apiFetch<{ ok: true }>(`/visitors/${id}`, { method: "DELETE" });
