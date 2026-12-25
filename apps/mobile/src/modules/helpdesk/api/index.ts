import type { HelpdeskKind, HelpdeskStatus } from '@boilerplate/contracts';
import { buildQueryString } from '@boilerplate/ui-common';
import { apiFetch } from '../../../core/api-client';

export type Ticket = {
  id: string;
  kind: HelpdeskKind;
  subject: string;
  body: string;
  status: HelpdeskStatus;
};
export type TicketDetail = Ticket & { replies: { id: string; body: string; createdAt: string }[] };
export type Announcement = { id: string; title: string; body: string; publishOn: string };
type Page<T> = { rows: T[]; total: number };

export const ticketPage = (limit: number, offset: number) =>
  apiFetch<Page<Ticket>>(`/helpdesk/me/tickets${buildQueryString({ limit, offset })}`);
export const announcementPage = (limit: number, offset: number) =>
  apiFetch<Page<Announcement>>(`/helpdesk/me/announcements${buildQueryString({ limit, offset })}`);
export const getTicket = (id: string) => apiFetch<TicketDetail>(`/helpdesk/me/tickets/${id}`);
export const raiseTicket = (body: object) => apiFetch<Ticket>('/helpdesk/me/tickets', { method: 'POST', body });
export const replyTicket = (id: string, body: string) =>
  apiFetch<TicketDetail>(`/helpdesk/me/tickets/${id}/replies`, { method: 'POST', body: { body } });
