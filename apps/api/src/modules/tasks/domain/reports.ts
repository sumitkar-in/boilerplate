import type { TaskDurationStats, TaskFlowDay } from '@boilerplate/contracts';

const DAY = 86_400_000;

export type FlowTask = {
  createdAt: Date;
  completedAt: Date | null;
  /** Status changes, oldest first. */
  history: { at: Date; category: string }[];
};

function categoryAt(task: FlowTask, end: number) {
  let category: string | undefined;
  for (const change of task.history)
    if (change.at.getTime() <= end) category = change.category;
  if (category) return category;
  // Older tasks have no history: all that is known is whether it was finished by then.
  return task.completedAt && task.completedAt.getTime() <= end
    ? 'done'
    : 'todo';
}

/** How many tasks stood in each category at the end of each of the last `days` days (UTC). */
export function flow(tasks: FlowTask[], days: number, now: Date) {
  const today = Date.parse(now.toISOString().slice(0, 10));
  return Array.from({ length: days }, (_, i): TaskFlowDay => {
    const start = today - (days - 1 - i) * DAY;
    const point = {
      date: new Date(start).toISOString().slice(0, 10),
      todo: 0,
      inProgress: 0,
      done: 0,
    };
    for (const task of tasks) {
      if (task.createdAt.getTime() >= start + DAY) continue;
      const category = categoryAt(task, start + DAY - 1);
      if (category === 'done') point.done += 1;
      else if (category === 'in_progress') point.inProgress += 1;
      else point.todo += 1;
    }
    return point;
  });
}

function stats(durations: number[]): TaskDurationStats {
  const sorted = [...durations].sort((a, b) => a - b);
  const count = sorted.length;
  if (!count) return { count, averageDays: null, medianDays: null };
  const round = (ms: number) => Math.round((ms / DAY) * 10) / 10;
  const middle = Math.floor(count / 2);
  const median =
    count % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return {
    count,
    averageDays: round(sorted.reduce((a, b) => a + b, 0) / count),
    medianDays: round(median),
  };
}

/** Lead time runs from creation, cycle time from first being worked on; both to completion. */
export function durations(tasks: FlowTask[], since: Date) {
  const lead: number[] = [];
  const cycle: number[] = [];
  for (const task of tasks) {
    const done = task.completedAt;
    if (!done || done < since) continue;
    lead.push(done.getTime() - task.createdAt.getTime());
    const started = task.history.find((h) => h.category === 'in_progress');
    if (started && started.at <= done)
      cycle.push(done.getTime() - started.at.getTime());
  }
  return { lead: stats(lead), cycle: stats(cycle) };
}
