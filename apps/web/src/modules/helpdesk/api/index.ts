import type {
  HelpdeskKind,
  HelpdeskPriority,
  HelpdeskStatus,
} from "@boilerplate/contracts";
import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ServerPage } from "../../../core/components/ServerListPage";

export type Ticket = {
  id: string;
  kind: HelpdeskKind;
  category: string;
  subject: string;
  body: string;
  status: HelpdeskStatus;
  priority: HelpdeskPriority;
  dueAt: string | null;
  overdue: boolean;
  createdAt: string;
  employeeName?: string;
};
export type TicketDetail = Ticket & {
  takenByMe?: boolean;
  replies: {
    id: string;
    body: string;
    internal: boolean;
    createdAt: string;
  }[];
};
export type HelpdeskAccess = {
  requests: boolean;
  grievances: boolean;
  announcements: boolean;
};
/** Your own tickets, or one of the two staff queues. */
export type Desk = "me/tickets" | "tickets" | "grievances";

const base = (desk: Desk) => `/helpdesk/${desk}`;

export const helpdeskAccess = () =>
  apiFetch<HelpdeskAccess>("/helpdesk/access");
export const ticketPage = (desk: Desk, q: ServerTableQuery) =>
  apiFetch<ServerPage<Ticket>>(`${base(desk)}${buildQueryString({ ...q })}`);
export const getTicket = (desk: Desk, id: string) =>
  apiFetch<TicketDetail>(`${base(desk)}/${id}`);
export const raiseTicket = (body: object) =>
  apiFetch<Ticket>(base("me/tickets"), { method: "POST", body });
export const replyTicket = (desk: Desk, id: string, body: object) =>
  apiFetch<TicketDetail>(`${base(desk)}/${id}/replies`, {
    method: "POST",
    body,
  });
export const updateTicket = (desk: Desk, id: string, body: object) =>
  apiFetch<TicketDetail>(`${base(desk)}/${id}`, { method: "PATCH", body });

export type Announcement = {
  id: string;
  title: string;
  body: string;
  publishOn: string;
  expireOn: string | null;
  branchId: string | null;
};

export const announcementPage = (own: boolean, q: ServerTableQuery) =>
  apiFetch<ServerPage<Announcement>>(
    `/helpdesk/${own ? "me/" : ""}announcements${buildQueryString({ ...q })}`,
  );
export const saveAnnouncement = (id: string | undefined, body: object) =>
  apiFetch<Announcement>(`/helpdesk/announcements${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST",
    body,
  });
export const removeAnnouncement = (id: string) =>
  apiFetch<unknown>(`/helpdesk/announcements/${id}`, { method: "DELETE" });
export const branches = () =>
  apiFetch<{ rows: { id: string; name: string }[] }>(
    "/org/branches?limit=200",
  ).then((r) => r.rows);

export type SlaTarget = { priority: HelpdeskPriority; hours: number };
type Tally = { key: string; count: number }[];
export type HelpdeskReport = {
  byStatus: Tally;
  byCategory: Tally;
  byPriority: Tally;
  overdue: number;
  averageResolveHours: number | null;
};
export const helpdeskReport = () =>
  apiFetch<HelpdeskReport>("/helpdesk/report");
export const slaTargets = () => apiFetch<SlaTarget[]>("/helpdesk/sla");
export const saveSla = (targets: { priority: string; hours?: number }[]) =>
  apiFetch<SlaTarget[]>("/helpdesk/sla", {
    method: "PUT",
    body: { targets },
  });
