import type { TaskType } from '@boilerplate/contracts';

/** Goal over epic over everyday work over subtask. */
const LEVEL: Record<TaskType, number> = {
  goal: 4,
  epic: 3,
  story: 2,
  task: 2,
  bug: 2,
  request: 2,
  subtask: 1,
};

/** A parent is never below its child; a goal has no parent and a subtask no children. */
export function mayHold(parent: TaskType, child: TaskType): boolean {
  return (
    parent !== 'subtask' && child !== 'goal' && LEVEL[parent] >= LEVEL[child]
  );
}
