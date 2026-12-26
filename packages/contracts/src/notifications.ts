/** Every kind of notification a person can be sent. */
export const NOTIFICATION_TYPES = [
  "tasks.mentioned",
  "tasks.task.created",
  "tasks.comment.added",
  "tasks.task.updated",
  "tasks.task.due",
  "tasks.reminder.due",
  "tasks.approval.requested",
  "tasks.approval.decided",
  "tasks.rule",
  "tasks.export",
  "tasks.request",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_PREFERENCE_CHANNELS = ["in_app", "email"] as const;
export type NotificationPreferenceChannel =
  (typeof NOTIFICATION_PREFERENCE_CHANNELS)[number];

/** What a person gets until they say otherwise. */
export const NOTIFICATION_DEFAULTS: Record<
  NotificationPreferenceChannel,
  boolean
> = { in_app: true, email: true };

export interface NotificationPreference {
  type: NotificationType;
  channel: NotificationPreferenceChannel;
  enabled: boolean;
}

export interface InboxNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  /** A path inside the app. */
  link: string;
  readAt: string | null;
  createdAt: string;
}

export const DIGEST_FREQUENCIES = ["off", "daily", "weekly"] as const;
export type DigestFrequency = (typeof DIGEST_FREQUENCIES)[number];
