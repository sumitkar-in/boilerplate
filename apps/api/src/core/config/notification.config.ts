import { registerAs } from '@nestjs/config';

/** The in-app inbox. Defaults are declared here once. */
export const notificationConfig = registerAs('notification', () => ({
  /** How often an open page asks whether there is anything new. */
  pollSeconds: Number(process.env.NOTIFICATION_POLL_SECONDS ?? 60),
}));

export type NotificationConfig = ReturnType<typeof notificationConfig>;
