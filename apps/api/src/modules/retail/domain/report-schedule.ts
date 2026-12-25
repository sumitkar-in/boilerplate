export const REPORT_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The last finished day, week (Monday to Sunday) or calendar month before `today`. */
export function previousPeriod(frequency: ReportFrequency, today: string) {
  const now = Date.parse(today);
  if (frequency === 'daily') {
    const day = iso(now - DAY);
    return { from: day, to: day };
  }
  if (frequency === 'weekly') {
    const sinceMonday = (new Date(now).getUTCDay() + 6) % 7;
    const monday = now - sinceMonday * DAY;
    return { from: iso(monday - 7 * DAY), to: iso(monday - DAY) };
  }
  const last = iso(Date.parse(`${today.slice(0, 7)}-01`) - DAY);
  return { from: `${last.slice(0, 7)}-01`, to: last };
}
