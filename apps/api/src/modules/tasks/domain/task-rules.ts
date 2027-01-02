export function formatTaskKey(projectCode: string, sequence: number): string {
  return `${projectCode}-${String(sequence).padStart(6, '0')}`;
}

/** True when following `next` from `startId` reaches `targetId` (parent chains, "blocks" links). */
export function reaches(
  startId: string,
  targetId: string,
  next: (id: string) => readonly string[],
): boolean {
  const seen = new Set<string>();
  const queue = [startId];
  while (queue.length) {
    const id = queue.pop() as string;
    if (id === targetId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...next(id));
  }
  return false;
}

/** Position between two neighbours on a board column. */
export function positionBetween(
  before: number | undefined,
  after: number | undefined,
): number {
  if (before !== undefined && after !== undefined) return (before + after) / 2;
  if (before !== undefined) return before + 1;
  if (after !== undefined) return after - 1;
  return 0;
}

const TRACKED = [
  'title',
  'status',
  'priority',
  'type',
  'sprintId',
  'sectionId',
  'componentId',
  'categoryId',
  'milestoneId',
  'releaseId',
  'projectId',
  'parentId',
  'storyPoints',
  'estimateMinutes',
  'startDate',
  'dueDate',
  'reporterId',
  'description',
  'primaryAssigneeId',
  'assigneeIds',
  'watcherIds',
  'labels',
  'customFields',
] as const;

/** Names of the fields that changed, plus readable old and new values for the short ones. */
export function describeChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { message: string; fields: string[] } {
  const fields = TRACKED.filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
  const parts = fields.map((key) =>
    key === 'status' || key === 'priority' || key === 'type'
      ? `${key} ${String(before[key])} -> ${String(after[key])}`
      : key
          .replace(/Ids?$/, '')
          .replace(/([A-Z])/g, ' $1')
          .toLowerCase(),
  );
  return {
    message: parts.length ? `Updated ${parts.join(', ')}` : 'Updated task',
    fields: [...fields],
  };
}

/** A task cannot start after it is due. */
export function datesInOrder(start: Date | null, due: Date | null): boolean {
  return !start || !due || start.getTime() <= due.getTime();
}
