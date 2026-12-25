import { registerAs } from '@nestjs/config';

/** Outbound webhooks. Defaults are declared here once. */
export const webhookConfig = registerAs('webhook', () => ({
  maxAttempts: Number(process.env.WEBHOOK_MAX_ATTEMPTS ?? 5),
  /** Wait before the first retry; it doubles each time. */
  retryDelayMs: Number(process.env.WEBHOOK_RETRY_DELAY_MS ?? 30_000),
  timeoutMs: Number(process.env.WEBHOOK_TIMEOUT_MS ?? 10_000),
  /** A subscription is switched off after this many deliveries in a row have failed for good. */
  disableAfter: Number(process.env.WEBHOOK_DISABLE_AFTER ?? 10),
  /** Allow http and private network addresses (development and tests only). */
  allowPrivateHosts: process.env.WEBHOOK_ALLOW_PRIVATE_HOSTS === 'true',
}));

export type WebhookConfig = ReturnType<typeof webhookConfig>;
