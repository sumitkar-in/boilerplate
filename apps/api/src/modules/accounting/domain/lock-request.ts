import type { LockRequestStatus } from '@boilerplate/contracts';

/** A broken approval rule; `forbidden` maps to 403, the rest to 409. */
export class LockRequestError extends Error {
  constructor(
    message: string,
    readonly forbidden = false,
  ) {
    super(message);
  }
}

export interface Decision {
  status: LockRequestStatus;
  requestedBy: string;
  actorId: string;
}

function assertPending(status: LockRequestStatus): void {
  if (status !== 'pending') {
    throw new LockRequestError(`The request is already ${status}`);
  }
}

/** Approving and rejecting are for a second person; the requester cancels instead. */
export function assertCanDecide(d: Decision): void {
  assertPending(d.status);
  if (d.actorId === d.requestedBy) {
    throw new LockRequestError(
      'Someone else must approve or reject your own request',
      true,
    );
  }
}

export function assertCanCancel(d: Decision): void {
  assertPending(d.status);
  if (d.actorId !== d.requestedBy) {
    throw new LockRequestError('Only the requester can cancel a request', true);
  }
}

/** A through-date request is void once the lock date is no longer the one it was raised against. */
export function assertNotStale(
  seen: string | null,
  current: string | null,
): void {
  if (seen !== current) {
    throw new LockRequestError(
      'The lock date changed after this request was raised: cancel it and ask again',
    );
  }
}
