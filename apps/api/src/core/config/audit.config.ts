import { registerAs } from '@nestjs/config';

const DEFAULT_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 200;

/** How hard the request-time audit write tries before it reports a failure. */
export const auditConfig = registerAs('audit', () => ({
  writeRetries: Number(process.env.AUDIT_WRITE_RETRIES ?? DEFAULT_RETRIES),
  writeRetryDelayMs: Number(
    process.env.AUDIT_WRITE_RETRY_DELAY_MS ?? DEFAULT_RETRY_DELAY_MS,
  ),
}));

export type AuditConfig = ReturnType<typeof auditConfig>;
