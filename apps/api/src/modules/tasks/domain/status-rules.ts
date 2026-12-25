import type {
  TaskStatusCategory,
  TaskStatusRequirement,
} from '@boilerplate/contracts';

export type StatusRule = {
  key: string;
  category: TaskStatusCategory;
  allowedTo?: string[] | null;
};

export function canMove(from: StatusRule, to: string): boolean {
  return from.key === to || !from.allowedTo || from.allowedTo.includes(to);
}

export type Candidate = {
  assigneeIds: readonly string[];
  dueDate: Date | null;
  description: string;
  storyPoints: number | null;
  estimateMinutes: number | null;
};

/** What the task still lacks to enter a status that asks for `required`. */
export function missingFor(
  required: readonly TaskStatusRequirement[],
  task: Candidate,
  openBlockers: number,
): TaskStatusRequirement[] {
  const has: Record<TaskStatusRequirement, boolean> = {
    assignee: task.assigneeIds.length > 0,
    dueDate: task.dueDate !== null,
    description: task.description.trim() !== '',
    storyPoints: task.storyPoints !== null,
    estimateMinutes: task.estimateMinutes !== null,
    blockersDone: openBlockers === 0,
  };
  return required.filter((need) => !has[need]);
}

/** A project must keep somewhere for work to start and somewhere for it to end. */
export function keepsBothEnds(
  statuses: ReadonlyArray<{ category: TaskStatusCategory }>,
): boolean {
  return (
    statuses.some((s) => s.category === 'todo') &&
    statuses.some((s) => s.category === 'done')
  );
}

/** A key from a name, unused among `taken`. */
export function statusKey(name: string, taken: ReadonlySet<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'status';
  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}_${n}`;
  return key;
}
