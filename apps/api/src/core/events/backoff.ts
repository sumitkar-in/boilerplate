export const MAX_EVENT_ATTEMPTS = 8;
export const LEASE_MS = 2 * 60_000;

const BASE_MS = 5_000;
const CAP_MS = 30 * 60_000;

/** Exponential backoff: 5s, 10s, 20s, ... capped at 30 min. `attempts` is the count already made (>= 1). */
export function backoffMs(attempts: number): number {
  const n = Math.max(1, Math.floor(attempts));
  return Math.min(CAP_MS, BASE_MS * 2 ** (n - 1));
}

export const truncateError = (e: unknown, max = 500): string => {
  const text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return text.slice(0, max);
};
