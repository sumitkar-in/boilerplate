const DAY = 86_400_000;
const WEEK_DAYS = 7;
const FIRST_DAY: Record<string, number> = {
  sunday: 0,
  monday: 1,
  saturday: 6,
};

export const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY)
    .toISOString()
    .slice(0, 10);

/** The first day of the company's week that holds `day` (YYYY-MM-DD). */
export function weekStartOf(day: string, startsOn: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const back = (weekday - (FIRST_DAY[startsOn] ?? 1) + WEEK_DAYS) % WEEK_DAYS;
  return addDays(day, -back);
}

export const lastDayOfWeek = (weekStart: string) =>
  addDays(weekStart, WEEK_DAYS - 1);
