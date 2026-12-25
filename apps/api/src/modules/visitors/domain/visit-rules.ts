import type { VisitorStatus } from '@boilerplate/contracts';

export type VisitAction = 'checkIn' | 'checkOut' | 'cancel';

/** A visit moves one way: expected -> checked in -> checked out, or expected -> cancelled. */
export const VISIT_TRANSITIONS: Record<
  VisitAction,
  { from: VisitorStatus; to: VisitorStatus }
> = {
  checkIn: { from: 'expected', to: 'checked_in' },
  checkOut: { from: 'checked_in', to: 'checked_out' },
  cancel: { from: 'expected', to: 'cancelled' },
};

/** A finished or cancelled visit is a closed record. */
export function isEditable(status: VisitorStatus): boolean {
  return status === 'expected' || status === 'checked_in';
}
