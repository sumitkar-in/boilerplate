export interface Assignment {
  primaryAssigneeId: string | null;
  assigneeIds: string[];
}

export interface AssignmentPatch {
  primaryAssigneeId?: string | null;
  assigneeIds?: string[];
}

export const unique = (values: readonly string[]): string[] =>
  Array.from(new Set(values));

/** Keeps the primary assignee and the assignee list consistent. Returns null when the patch touches neither. */
export function resolveAssignment(
  before: Assignment,
  patch: AssignmentPatch,
): Assignment | null {
  const { primaryAssigneeId: primary, assigneeIds: ids } = patch;
  if (primary === undefined && ids === undefined) return null;

  if (ids === undefined) {
    const others = before.assigneeIds.filter(
      (id) => id !== before.primaryAssigneeId && id !== primary,
    );
    return {
      primaryAssigneeId: primary ?? null,
      assigneeIds: primary ? [primary, ...others] : others,
    };
  }

  const next = unique(ids);
  if (primary === undefined) {
    const kept =
      before.primaryAssigneeId && next.includes(before.primaryAssigneeId)
        ? before.primaryAssigneeId
        : (next[0] ?? null);
    return { primaryAssigneeId: kept, assigneeIds: next };
  }
  return {
    primaryAssigneeId: primary,
    assigneeIds: primary ? unique([primary, ...next]) : next,
  };
}
