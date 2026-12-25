import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';

export type SummaryDay = {
  status: string;
  absentUnits: number;
  overtimeMinutes: number;
};

/**
 * One person's month for payroll. `unpaidLeave` is what Leave reports and never overlaps absence, since a day on
 * leave is not absent. Someone who missed every working day is paid nothing, weekly offs and holidays included.
 */
export function summarise(
  days: SummaryDay[],
  unpaidLeave: number,
  daysInMonth: number,
) {
  const absent = days.reduce((sum, d) => sum + d.absentUnits, 0);
  const working = days.filter(
    (d) => !['weekly_off', 'holiday', 'not_tracked'].includes(d.status),
  );
  const missedAll =
    working.length > 0 &&
    working.every((d) => d.absentUnits >= LEAVE_UNITS_PER_DAY);
  const whole = daysInMonth * LEAVE_UNITS_PER_DAY;
  return {
    unpaidUnits: missedAll ? whole : Math.min(absent + unpaidLeave, whole),
    overtimeMinutes: days.reduce((sum, d) => sum + d.overtimeMinutes, 0),
    presentDays: days.filter((d) => d.status === 'present').length,
  };
}
