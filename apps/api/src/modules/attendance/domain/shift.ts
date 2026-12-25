import type { ShiftTarget } from '@boilerplate/contracts';

/** Minutes from midnight of the work date. */
export type Segment = { start: number; end: number };

export class ShiftRuleError extends Error {}

const DAY = 24 * 60;

/** Segments must be in order, not overlap, start on the work date and span at most a day. */
export function assertSegments(segments: Segment[]): void {
  if (!segments.length) throw new ShiftRuleError('A shift needs working hours');
  let previousEnd = 0;
  for (const { start, end } of segments) {
    if (start < previousEnd || start >= DAY * 2 || end <= start)
      throw new ShiftRuleError('Shift hours must be in order and not overlap');
    previousEnd = end;
  }
  if (segments[0].start >= DAY)
    throw new ShiftRuleError('A shift starts on its own date');
  if (previousEnd - segments[0].start > DAY)
    throw new ShiftRuleError('A shift cannot be longer than a day');
}

export type Assignment = {
  shiftId: string;
  targetType: ShiftTarget;
  targetId: string | null;
  fromDate: string;
  toDate: string | null;
};

export type Placement = {
  employeeId: string;
  departmentId: string | null;
  branchId: string | null;
};

const idFor: Record<ShiftTarget, (p: Placement) => string | null> = {
  employee: (p) => p.employeeId,
  department: (p) => p.departmentId,
  branch: (p) => p.branchId,
  default: () => null,
};

/**
 * The assignment that applies on a date: the most specific target wins (employee, department, branch, default),
 * and within one level the one that started last.
 */
export function resolveAssignment<T extends Assignment>(
  assignments: T[],
  placement: Placement,
  date: string,
): T | null {
  const current = assignments.filter(
    (a) => a.fromDate <= date && (!a.toDate || date <= a.toDate),
  );
  for (const level of [
    'employee',
    'department',
    'branch',
    'default',
  ] as const) {
    const id = idFor[level](placement);
    if (level !== 'default' && !id) continue;
    const own = current
      .filter((a) => a.targetType === level && a.targetId === id)
      .sort((a, b) => b.fromDate.localeCompare(a.fromDate));
    if (own.length) return own[0];
  }
  return null;
}
