import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';

export class LeaveRuleError extends Error {}

export type Calendar = {
  weeklyOff: number[];
  holidays: ReadonlySet<string>;
  /** One person's own plan where it differs: true is a day off. */
  overrides?: ReadonlyMap<string, boolean>;
};

const DAY_MS = 86_400_000;
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** The leave year a date falls in, named after the calendar year it starts in. */
export function leaveYearOf(iso: string, startMonth: number): number {
  const [year, month] = iso.split('-').map(Number);
  return month >= startMonth ? year : year - 1;
}

export const isWorkingDay = (date: string, calendar: Calendar): boolean => {
  const planned = calendar.overrides?.get(date);
  if (planned !== undefined) return !planned;
  return (
    !calendar.weeklyOff.includes(new Date(time(date)).getUTCDay()) &&
    !calendar.holidays.has(date)
  );
};

/** Leave taken in hours on one working day, as a part of the standard day. */
export function hourUnits(hours: number, dayMinutes: number): number {
  const units = Math.round((hours * 60 * LEAVE_UNITS_PER_DAY) / dayMinutes);
  if (units <= 0 || units >= LEAVE_UNITS_PER_DAY)
    throw new LeaveRuleError('Hourly leave is for less than a full day');
  return units;
}

/** How much a request uses, in leave units. */
export function countLeaveUnits(
  from: string,
  to: string,
  halfDay: boolean,
  calendar: Calendar,
  countNonWorking: boolean,
): number {
  if (to < from) throw new LeaveRuleError('The leave ends before it starts');
  if (halfDay && from !== to)
    throw new LeaveRuleError('A half day must start and end on the same date');
  const isOff = (at: number) =>
    !isWorkingDay(new Date(at).toISOString().slice(0, 10), calendar);
  // Non-working days at either end never count, even under the sandwich rule.
  let first = time(from);
  let last = time(to);
  while (first <= last && isOff(first)) first += DAY_MS;
  while (last >= first && isOff(last)) last -= DAY_MS;
  let days = 0;
  for (let at = first; at <= last; at += DAY_MS) {
    if (countNonWorking || !isOff(at)) days += 1;
  }
  if (days === 0)
    throw new LeaveRuleError('There is no working day in that range');
  return halfDay ? LEAVE_UNITS_PER_DAY / 2 : days * LEAVE_UNITS_PER_DAY;
}
