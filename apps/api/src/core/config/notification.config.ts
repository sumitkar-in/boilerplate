import { registerAs } from '@nestjs/config';

/** The in-app inbox. Defaults are declared here once. */
export const notificationConfig = registerAs('notification', () => ({
  /** How often an open page asks whether there is anything new. */
  pollSeconds: Number(process.env.NOTIFICATION_POLL_SECONDS ?? 60),
  /** How often the worker looks for digests that are due. */
  digestCron: process.env.NOTIFICATION_DIGEST_CRON ?? '0 * * * *',
  /** The hour, in the company's time zone, from which a day's digest may go. */
  digestHour: Number(process.env.NOTIFICATION_DIGEST_HOUR ?? 8),
  /** The day weekly digests go: 1 is Monday, 7 is Sunday. */
  digestWeekday: Number(process.env.NOTIFICATION_DIGEST_WEEKDAY ?? 1),
  /** The most lines one digest lists; the rest are counted. */
  digestMaxItems: Number(process.env.NOTIFICATION_DIGEST_MAX_ITEMS ?? 50),
}));

export type NotificationConfig = ReturnType<typeof notificationConfig>;
