import type { HelpdeskStatus } from '@boilerplate/contracts';

const NEXT: Record<HelpdeskStatus, readonly HelpdeskStatus[]> = {
  open: ['in_progress', 'resolved', 'closed'],
  in_progress: ['open', 'resolved', 'closed'],
  resolved: ['in_progress', 'closed'],
  closed: [],
};

/** Closed is final: a new matter is a new ticket. */
export const canMove = (from: HelpdeskStatus, to: HelpdeskStatus) =>
  NEXT[from].includes(to);

/** The status after the employee writes again, or null when they may not. */
export const afterEmployeeReply = (
  status: HelpdeskStatus,
): HelpdeskStatus | null =>
  status === 'closed' ? null : status === 'resolved' ? 'open' : status;
