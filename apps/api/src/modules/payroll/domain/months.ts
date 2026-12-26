/** `2026-12` plus 2 is `2027-02`. */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7);
}

export type WeekPart = { month: string; from: string; to: string };

const DAYS_IN_WEEK = 7;

/** The seven days from a date, cut where the month changes: each month takes back only its own days. */
export function weekParts(weekStart: string): WeekPart[] {
  const parts: WeekPart[] = [];
  for (let n = 0; n < DAYS_IN_WEEK; n++) {
    const day = new Date(Date.parse(weekStart) + n * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const month = day.slice(0, 7);
    const last = parts.at(-1);
    if (last?.month === month) last.to = day;
    else parts.push({ month, from: day, to: day });
  }
  return parts;
}
