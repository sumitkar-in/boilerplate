import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';

export type SummaryDay = {
  status: string;
  absentUnits: number;
  unpaidLeaveUnits: number;
  overtimeMinutes: number;
};

const OFF = ['weekly_off', 'holiday'];

/**
 * One person's month for payroll, from the days they were employed. Unpaid is absence plus unpaid leave, which
 * never overlap. Someone who missed every working day of a fully tracked month is paid nothing, weekly offs and
 * holidays included; with any day untracked that cannot be said, so only the missed days count.
 */
export function summarise(days: SummaryDay[], daysInMonth: number) {
  const missed = (d: SummaryDay) => d.absentUnits + d.unpaidLeaveUnits;
  const working = days.filter((d) => !OFF.includes(d.status));
  const missedAll =
    working.length > 0 &&
    days.every((d) => d.status !== 'not_tracked') &&
    working.every((d) => missed(d) >= LEAVE_UNITS_PER_DAY);
  const whole = daysInMonth * LEAVE_UNITS_PER_DAY;
  return {
    unpaidUnits: missedAll
      ? whole
      : Math.min(
          days.reduce((sum, d) => sum + missed(d), 0),
          whole,
        ),
    overtimeMinutes: days.reduce((sum, d) => sum + d.overtimeMinutes, 0),
    presentDays: days.filter((d) => d.status === 'present').length,
  };
}
