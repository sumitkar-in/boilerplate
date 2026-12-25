import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';

export type SummaryDay = {
  workDate: string;
  shiftId: string | null;
  status: string;
  absentUnits: number;
  unpaidLeaveUnits: number;
  workedMinutes: number;
  overtimeMinutes: number;
  leaveUnits?: number;
  duty?: string | null;
  fullDayMinutes?: number;
};

const OFF = ['weekly_off', 'holiday'];
const WORKED = ['present', 'half_day'];
// Statuses a daily-wage worker is paid for, less any part absent or unpaid.
const PAID = ['present', 'half_day', 'leave', 'missing_punch'];

/**
 * Hours paid at the ordinary rate. Time beyond a shift is overtime, paid only if approved, so it is not counted
 * here. Paid leave is credited, and so is a day away on duty or with an accepted missing punch.
 */
function ordinaryMinutes(d: SummaryDay): number {
  if (OFF.includes(d.status)) return 0;
  const full = d.fullDayMinutes ?? 0;
  const share = (units: number) =>
    Math.round((full * units) / LEAVE_UNITS_PER_DAY);
  const worked = Math.max(d.workedMinutes - d.overtimeMinutes, 0);
  if (d.duty || d.status === 'missing_punch') {
    const missed = d.absentUnits + d.unpaidLeaveUnits;
    return Math.max(worked, share(Math.max(LEAVE_UNITS_PER_DAY - missed, 0)));
  }
  return worked + share(Math.max((d.leaveUnits ?? 0) - d.unpaidLeaveUnits, 0));
}

/**
 * One person's month for payroll, from the days they were employed. Unpaid is absence plus unpaid leave, which
 * never overlap. Someone who missed every working day of a fully tracked month is paid nothing, weekly offs and
 * holidays included; with any day untracked that cannot be said, so only the missed days count. Overtime is paid
 * only as far as it was both worked and approved (`approved`: minutes by date).
 */
export function summarise(
  days: SummaryDay[],
  daysInMonth: number,
  approved: ReadonlyMap<string, number> = new Map(),
) {
  const missed = (d: SummaryDay) => d.absentUnits + d.unpaidLeaveUnits;
  const working = days.filter((d) => !OFF.includes(d.status));
  const missedAll =
    working.length > 0 &&
    days.every((d) => d.status !== 'not_tracked') &&
    working.every((d) => missed(d) >= LEAVE_UNITS_PER_DAY);
  const whole = daysInMonth * LEAVE_UNITS_PER_DAY;
  const paidOvertime = (match: (status: string) => boolean) =>
    days
      .filter((d) => match(d.status))
      .reduce(
        (sum, d) =>
          sum + Math.min(d.overtimeMinutes, approved.get(d.workDate) ?? 0),
        0,
      );
  const shiftDays: Record<string, number> = {};
  for (const d of days)
    if (d.shiftId && WORKED.includes(d.status))
      shiftDays[d.shiftId] = (shiftDays[d.shiftId] ?? 0) + 1;
  return {
    unpaidUnits: missedAll
      ? whole
      : Math.min(
          days.reduce((sum, d) => sum + missed(d), 0),
          whole,
        ),
    overtimeMinutes: days.reduce((sum, d) => sum + d.overtimeMinutes, 0),
    presentDays: days.filter((d) => d.status === 'present').length,
    otWorkingMinutes: paidOvertime((s) => !OFF.includes(s)),
    otWeeklyOffMinutes: paidOvertime((s) => s === 'weekly_off'),
    otHolidayMinutes: paidOvertime((s) => s === 'holiday'),
    workedMinutes: days.reduce((sum, d) => sum + d.workedMinutes, 0),
    shiftDays,
    paidDayUnits: days
      .filter((d) => PAID.includes(d.status))
      .reduce(
        (sum, d) => sum + Math.max(LEAVE_UNITS_PER_DAY - missed(d), 0),
        0,
      ),
    regularMinutes: days.reduce((sum, d) => sum + ordinaryMinutes(d), 0),
    untrackedDays: days.filter((d) => d.status === 'not_tracked').length,
  };
}
