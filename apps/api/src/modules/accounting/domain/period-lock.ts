/** A broken period-lock rule; the service maps it to 400 (or 409 for a locked date). */
export class PeriodLockError extends Error {}

/** Shortest written reason accepted for reopening or refusing (moves to settings with R-7). */
export const MIN_REASON_LENGTH = 3;

/** Thrown when a posting date falls in a locked period. */
export class PeriodLockedError extends PeriodLockError {}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Plain `YYYY-MM-DD` strings compare correctly as text; this only checks they are real calendar dates. */
export function assertRealDate(value: string, label = 'Date'): void {
  const m = DATE.exec(value);
  if (!m) throw new PeriodLockError(`${label} must be YYYY-MM-DD`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== mo - 1 ||
    probe.getUTCDate() !== d
  ) {
    throw new PeriodLockError(`${label} "${value}" is not a real date`);
  }
}

/**
 * A voucher dated on or before the lock date is refused: the lock date itself is locked.
 * `lockedThrough` null means nothing is locked.
 */
export function assertOpen(
  voucherDate: string,
  lockedThrough: string | null,
): void {
  if (lockedThrough !== null && voucherDate <= lockedThrough) {
    throw new PeriodLockedError(
      `The books are locked through ${lockedThrough}: a voucher cannot be dated ${voucherDate}`,
    );
  }
}

export interface LockChange {
  previous: string | null;
  next: string | null;
  today: string;
  reason: string;
}

export type LockDirection = 'locked' | 'unlocked';

/**
 * Validates a change of the lock date and says whether it closes more of the books or reopens some.
 * `next` null removes the lock. The clock is passed in (UTC date); reopening needs a written reason; a change
 * to the same value is rejected so the log never records a no-op.
 */
export function validateLockChange(c: LockChange): LockDirection {
  if (c.next !== null) {
    assertRealDate(c.next, 'Lock date');
    if (c.next > c.today) {
      throw new PeriodLockError('The lock date cannot be in the future');
    }
  }
  if (c.next === c.previous) {
    throw new PeriodLockError('The books are already locked through that date');
  }
  const reopens =
    c.previous !== null && (c.next === null || c.next < c.previous);
  if (reopens && c.reason.trim().length < MIN_REASON_LENGTH) {
    throw new PeriodLockError(
      `Reopening a locked period needs a reason of at least ${MIN_REASON_LENGTH} characters`,
    );
  }
  return reopens ? 'unlocked' : 'locked';
}

export interface RangeInput {
  from: string;
  to: string;
  today: string;
}

/** A locked range runs from a real date to a real date on or after it, and not into the future. */
export function validateRange(r: RangeInput): void {
  assertRealDate(r.from, 'From date');
  assertRealDate(r.to, 'To date');
  if (r.from > r.to) {
    throw new PeriodLockError('The from date must be on or before the to date');
  }
  if (r.to > r.today) {
    throw new PeriodLockError('The to date cannot be in the future');
  }
}

export interface LockedRange {
  fromDate: string;
  toDate: string;
}

/** The first active range holding the date, or null. */
export function rangeHolding(
  voucherDate: string,
  ranges: readonly LockedRange[],
): LockedRange | null {
  return (
    ranges.find((r) => voucherDate >= r.fromDate && voucherDate <= r.toDate) ??
    null
  );
}

/** The first active range that overlaps [from, to], or null. */
export function overlapping(
  from: string,
  to: string,
  ranges: readonly LockedRange[],
): LockedRange | null {
  return ranges.find((r) => from <= r.toDate && to >= r.fromDate) ?? null;
}
