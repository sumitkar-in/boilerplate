import type { TaskHints, TaskPriority } from '@boilerplate/contracts';

const DAY = 86_400_000;

export type Related = {
  priority: TaskPriority;
  assigneeId: string | null;
  createdAt: Date;
  completedAt: Date | null;
};

/** The most frequent value, only when enough tasks agree on it. */
function common<T>(values: T[], agreeing: number): T | undefined {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [best] = [...counts].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= agreeing ? best[0] : undefined;
}

export function suggest(
  related: Related[],
  today: Date,
  agreeing: number,
): TaskHints['suggestion'] {
  const days = related
    .filter((r) => r.completedAt)
    .map((r) => (r.completedAt!.getTime() - r.createdAt.getTime()) / DAY)
    .sort((a, b) => a - b);
  const median = days[Math.floor(days.length / 2)];
  return {
    priority: common(
      related.map((r) => r.priority),
      agreeing,
    ),
    assigneeId: common(
      related.flatMap((r) => (r.assigneeId ? [r.assigneeId] : [])),
      agreeing,
    ),
    dueDate:
      days.length >= agreeing
        ? new Date(today.getTime() + Math.max(1, Math.ceil(median)) * DAY)
            .toISOString()
            .slice(0, 10)
        : undefined,
    basedOn: related.length,
  };
}
