import { registerAs } from '@nestjs/config';

export const aiConfig = registerAs('ai', () => {
  const enabled = process.env.AI_ENABLED === 'true';
  const signingKey = process.env.AI_SIGNING_KEY || '';
  const serviceUrl = (
    process.env.AI_SERVICE_URL || 'http://localhost:8000'
  ).replace(/\/+$/, '');
  if (enabled && !/^[a-f0-9]{64}$/i.test(signingKey))
    throw new Error('AI_SIGNING_KEY must be 32 random bytes in hex');
  if (
    enabled &&
    !/^http:\/\/(ai|localhost|127\.0\.0\.1):8000$/.test(serviceUrl) &&
    new URL(serviceUrl).protocol !== 'https:'
  )
    throw new Error('External AI connections require HTTPS');
  /** How long one completion may take; a small model on a CPU is slow. */
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS) || 60_000;
  return { enabled, serviceUrl, signingKey, timeoutMs };
});

export type AiConfig = ReturnType<typeof aiConfig>;

/** Bounds of reading a bill. Defaults are declared here once. */
export const aiLimits = () => ({
  scanBytes: Number(process.env.AI_SCAN_MAX_BYTES) || 5 * 1024 * 1024,
  scanChars: Number(process.env.AI_SCAN_MAX_CHARS) || 6000,
  scanLines: Number(process.env.AI_SCAN_MAX_LINES) || 100,
});

/** How much is looked at to suggest an expense account. */
export const expenseSuggestLimits = () => ({
  history: Number(process.env.EXPENSE_SUGGEST_HISTORY) || 2000,
  ledgers: Number(process.env.EXPENSE_SUGGEST_LEDGERS) || 100,
});
