import type { SalesFrequency } from '@boilerplate/contracts';

/**
 * The date of run number `n` (0 is the start date). Months are counted from the start, so a schedule begun on the
 * 31st lands on the last day of shorter months and returns to the 31st afterwards.
 */
export function runDate(
  start: string,
  frequency: SalesFrequency,
  n: number,
): string {
  const [y, m, d] = start.split('-').map(Number);
  if (frequency !== 'monthly') {
    const days = n * (frequency === 'weekly' ? 7 : 1);
    return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
  }
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay)))
    .toISOString()
    .slice(0, 10);
}
