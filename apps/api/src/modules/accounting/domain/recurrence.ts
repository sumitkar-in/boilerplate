import type { RecurringFrequency } from '@boilerplate/contracts';

const DAYS: Partial<Record<RecurringFrequency, number>> = {
  daily: 1,
  weekly: 7,
};
const MONTHS: Partial<Record<RecurringFrequency, number>> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

/**
 * The date of occurrence `n` (0 is the start). Counted from the start each time, so a day clamped to a short
 * month's end returns to the original day in the next long one.
 */
export function occurrence(
  start: string,
  frequency: RecurringFrequency,
  n: number,
): string {
  const [y, m, d] = start.split('-').map(Number);
  const days = DAYS[frequency];
  if (days) return iso(Date.UTC(y, m - 1, d + days * n));
  const month = m - 1 + MONTHS[frequency]! * n;
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, month, Math.min(d, last)));
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** `date` moved by as many days as separate `from` and `to`. */
export function shiftDate(date: string, from: string, to: string): string {
  return iso(Date.parse(date) + Date.parse(to) - Date.parse(from));
}
