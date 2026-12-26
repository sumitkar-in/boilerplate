import {
  TASK_RISK,
  type TaskAtRisk,
  type TaskRiskReason,
} from '@boilerplate/contracts';

export type RiskTask = {
  id: string;
  taskKey: string;
  title: string;
  dueDate: Date | null;
  started: boolean;
  assigned: boolean;
  estimateMinutes: number | null;
  loggedMinutes: number;
  /** Due dates of the unfinished tasks blocking this one. */
  blockers: (Date | null)[];
};

const DAY = 86_400_000;

/** Signs that an open task will be late, read from what is recorded about it. */
export function risks(tasks: RiskTask[], today: Date): TaskAtRisk[] {
  const soon = today.getTime() + TASK_RISK.soonDays * DAY;
  return tasks
    .map((task) => {
      const due = task.dueDate;
      const late = !!due && due < today;
      const near = !!due && !late && due.getTime() <= soon;
      const found: [TaskRiskReason, boolean][] = [
        ['overdue', late],
        ['blocked', task.blockers.length > 0],
        ['blocker_late', !!due && task.blockers.some((b) => !!b && b > due)],
        ['not_started', near && !task.started],
        [
          'over_estimate',
          !!task.estimateMinutes && task.loggedMinutes > task.estimateMinutes,
        ],
        ['unassigned', (late || near) && !task.assigned],
      ];
      return {
        taskKey: task.taskKey,
        title: task.title,
        dueDate: due?.toISOString().slice(0, 10) ?? null,
        reasons: found.filter(([, is]) => is).map(([reason]) => reason),
      };
    })
    .filter((t) => t.reasons.length)
    .sort(
      (a, b) =>
        b.reasons.length - a.reasons.length ||
        (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
    )
    .slice(0, TASK_RISK.shown);
}
