import type { HelpdeskStatus } from '@boilerplate/contracts';

const HOUR_MS = 3_600_000;
const SETTLED: readonly HelpdeskStatus[] = ['resolved', 'closed'];

export const isSettled = (status: HelpdeskStatus) => SETTLED.includes(status);

/** When an answer is due: clock hours from raising. No target, no date. */
export const dueAt = (raisedAt: Date, hours: number | undefined) =>
  hours ? new Date(raisedAt.getTime() + hours * HOUR_MS) : null;

/** A settled ticket is late if it was settled after its time, an open one if the time has passed. */
export function isOverdue(
  ticket: { dueAt: Date | null; resolvedAt: Date | null },
  now: Date,
) {
  return !!ticket.dueAt && (ticket.resolvedAt ?? now) > ticket.dueAt;
}

/** What a change of status does to the settled time. */
export function resolvedAtFor(
  from: HelpdeskStatus,
  to: HelpdeskStatus,
  now: Date,
): Date | null | undefined {
  if (isSettled(to)) return isSettled(from) ? undefined : now;
  return isSettled(from) ? null : undefined;
}
