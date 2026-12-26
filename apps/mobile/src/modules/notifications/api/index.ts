import type { InboxNotification } from '@boilerplate/contracts';
import { apiFetch } from '../../../core/api-client';

export const listInbox = (limit: number, offset: number) =>
  apiFetch<{ rows: InboxNotification[]; total: number }>(
    `/notifications/inbox?limit=${limit}&offset=${offset}`,
  );
export const markRead = (id: string) =>
  apiFetch<void>(`/notifications/inbox/${id}/read`, { method: 'POST' });
