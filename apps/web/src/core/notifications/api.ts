import type {
  InboxNotification,
  NotificationPreference,
} from "@boilerplate/contracts";
import { apiFetch } from "../api-client";

export const listInbox = (limit: number, offset: number) =>
  apiFetch<{ rows: InboxNotification[]; total: number }>(
    `/notifications/inbox?limit=${limit}&offset=${offset}`,
  );
export const unreadCount = () =>
  apiFetch<{ unread: number; pollSeconds: number }>(
    "/notifications/inbox/unread",
  );
export const markRead = (id: string) =>
  apiFetch<void>(`/notifications/inbox/${id}/read`, { method: "POST" });
export const markAllRead = () =>
  apiFetch<void>("/notifications/inbox/read-all", { method: "POST" });
export const listPreferences = () =>
  apiFetch<NotificationPreference[]>("/notifications/preferences");
export const savePreference = (body: NotificationPreference) =>
  apiFetch<NotificationPreference[]>("/notifications/preferences", {
    method: "PUT",
    body,
  });

/** Told to the bell when the inbox page marks something read. */
export const INBOX_CHANGED = "boilerplate:inbox-changed";
