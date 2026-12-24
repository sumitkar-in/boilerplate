export function isDateOrderValid(
  start: Date | null,
  end: Date | null,
): boolean {
  return !start || !end || start.getTime() <= end.getTime();
}

export interface BurndownTask {
  storyPoints: number | null;
  completedAt: Date | null;
}

export interface BurndownPoint {
  date: string;
  remaining: number;
  ideal: number;
}

const DAY_MS = 86_400_000;
const isoDay = (value: Date) => value.toISOString().slice(0, 10);

/**
 * Remaining story points at the end of each sprint day. Unestimated tasks count as zero points.
 * `maxDays` bounds the series when a sprint has implausible dates.
 */
export function burndown(
  tasks: readonly BurndownTask[],
  start: Date,
  end: Date,
  maxDays = 366,
): BurndownPoint[] {
  const total = tasks.reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
  const days = Math.min(
    maxDays,
    Math.floor((Date.parse(isoDay(end)) - Date.parse(isoDay(start))) / DAY_MS) +
      1,
  );
  return Array.from({ length: Math.max(0, days) }, (_, index) => {
    const date = isoDay(new Date(Date.parse(isoDay(start)) + index * DAY_MS));
    const done = tasks
      .filter((t) => t.completedAt && isoDay(t.completedAt) <= date)
      .reduce((sum, t) => sum + (t.storyPoints ?? 0), 0);
    const ideal = days <= 1 ? 0 : total - (total * index) / (days - 1);
    return {
      date,
      remaining: total - done,
      ideal: Math.round(ideal * 10) / 10,
    };
  });
}
