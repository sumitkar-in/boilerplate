export interface BackoffConfig {
  baseMs: number;
  capMs: number;
}

/** Exponential backoff: base, 2x base, 4x base, ... capped. `attempts` is the count already made (>= 1). */
export function backoffMs(attempts: number, cfg: BackoffConfig): number {
  const n = Math.max(1, Math.floor(attempts));
  return Math.min(cfg.capMs, cfg.baseMs * 2 ** (n - 1));
}

export const truncateError = (e: unknown, max = 500): string => {
  const text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  return text.slice(0, max);
};
