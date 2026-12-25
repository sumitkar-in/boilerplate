import type { HelpdeskKind, HelpdeskStatus } from "@boilerplate/contracts";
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
