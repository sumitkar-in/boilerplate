import {
  LEAVE_UNITS_PER_DAY,
  type AttendanceStatus,
} from '@boilerplate/contracts';

const MINUTE = 60_000;
const HALF = LEAVE_UNITS_PER_DAY / 2;

/** A shift on one date as instants. */
export type ShiftWindow = {
  date: string;
  start: number;
  end: number;
  breakMinutes: number;
  graceInMinutes: number;
  graceOutMinutes: number;
  fullDayMinutes: number;
  halfDayMinutes: number;
  overtimeAfterMinutes: number | null;
  isFlexible: boolean;
};

/**
 * The work date a punch belongs to: a shift whose window holds it, nearest shift first. Null when no shift claims
 * it; the caller then uses the calendar date.
 */
export function workDateOf(
  punch: number,
  shifts: ShiftWindow[],
  beforeMinutes: number,
  afterMinutes: number,
): string | null {
  const distance = (s: ShiftWindow) =>
    Math.max(s.start - punch, punch - s.end, 0);
  const holding = shifts
    .filter(
      (s) =>
        punch >= s.start - beforeMinutes * MINUTE &&
        punch <= s.end + afterMinutes * MINUTE,
    )
    .sort((a, b) => distance(a) - distance(b));
  return holding[0]?.date ?? null;
}

export type DayInput = {
  shift: ShiftWindow | null;
  /** Instants of this work date's punches, in order. */
  punches: number[];
  offDay: 'holiday' | 'weekly_off' | null;
  leaveUnits: number;
  tracked: boolean;
  /** An approved day worked away from the usual place: it counts as worked without punches. */
  onDuty?: boolean;
  /** No more punches can belong to this date. */
  over: boolean;
};

export type DayResult = {
  status: AttendanceStatus;
  firstIn: number | null;
  lastOut: number | null;
  workedMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  earlyMinutes: number;
  overtimeMinutes: number;
  leaveUnits: number;
  absentUnits: number;
};

const minutes = (ms: number) => Math.floor(ms / MINUTE);

/**
 * Punches pair up as in and out. Gaps between pairs count towards the shift's break; whatever was not punched is
 * taken off, but never pushing a stay below the half day it covered (someone who left at lunch took no lunch).
 */
function worked(punches: number[], shiftBreak: number, halfDay: number) {
  let inside = 0;
  let gaps = 0;
  for (let i = 0; i + 1 < punches.length; i += 2) {
    inside += punches[i + 1] - punches[i];
    if (i + 2 < punches.length) gaps += punches[i + 2] - punches[i + 1];
  }
  const stayed = minutes(inside);
  const unpunched = Math.max(shiftBreak - minutes(gaps), 0);
  const workedMinutes = Math.max(stayed - unpunched, Math.min(stayed, halfDay));
  return {
    workedMinutes,
    breakMinutes: minutes(gaps) + stayed - workedMinutes,
  };
}

export function computeDay(input: DayInput): DayResult {
  const { shift, punches, offDay, tracked, over } = input;
  const leaveUnits = Math.min(input.leaveUnits, LEAVE_UNITS_PER_DAY);
  const odd = punches.length % 2 === 1;
  const time = worked(
    punches,
    shift?.breakMinutes ?? 0,
    shift?.halfDayMinutes ?? 0,
  );
  const result: DayResult = {
    status: 'not_tracked',
    firstIn: punches[0] ?? null,
    lastOut: punches.length > 1 && !odd ? punches[punches.length - 1] : null,
    ...time,
    lateMinutes: 0,
    earlyMinutes: 0,
    overtimeMinutes: 0,
    leaveUnits,
    absentUnits: 0,
  };
  if (!shift || !tracked) return result;
  if (offDay) {
    // Anything worked on a day off is all extra.
    const extra = shift.overtimeAfterMinutes === null ? 0 : time.workedMinutes;
    return { ...result, status: offDay, overtimeMinutes: extra };
  }
  if (leaveUnits >= LEAVE_UNITS_PER_DAY) return { ...result, status: 'leave' };
  if (input.onDuty) return { ...result, status: 'present' };
  if (!over && (odd || !punches.length))
    return { ...result, status: 'pending' };
  if (odd) return { ...result, status: 'missing_punch' };

  // Late and early are only meaningful for a whole working day at fixed hours.
  if (!shift.isFlexible && !leaveUnits && punches.length) {
    const late = minutes(punches[0] - shift.start);
    if (late > shift.graceInMinutes) result.lateMinutes = late;
    const early = minutes(shift.end - punches[punches.length - 1]);
    if (over && early > shift.graceOutMinutes) result.earlyMinutes = early;
  }
  const credit =
    time.workedMinutes >= shift.fullDayMinutes
      ? LEAVE_UNITS_PER_DAY
      : time.workedMinutes >= shift.halfDayMinutes
        ? HALF
        : 0;
  const extra = time.workedMinutes - shift.fullDayMinutes;
  if (shift.overtimeAfterMinutes !== null && extra > shift.overtimeAfterMinutes)
    result.overtimeMinutes = extra;
  if (!over) return { ...result, status: 'pending' };
  result.absentUnits = Math.max(LEAVE_UNITS_PER_DAY - leaveUnits - credit, 0);
  result.status = !result.absentUnits
    ? 'present'
    : result.absentUnits >= LEAVE_UNITS_PER_DAY
      ? 'absent'
      : 'half_day';
  return result;
}
