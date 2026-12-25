import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';
import type { Stint } from './accrual';
import { countLeaveUnits, isWorkingDay, type Calendar } from './leave-days';

const DAY_MS = 86_400_000;

export type UnpaidRequest = {
  fromDate: string;
  toDate: string;
  units: number;
  countNonWorking: boolean;
};

const datesBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY_MS)
    out.push(new Date(at).toISOString().slice(0, 10));
  return out;
};

/**
 * Unpaid units for one person in one month, counting only days they were employed. When unpaid leave covers every
 * working day of those, the whole month is unpaid: weekly offs between separate requests are not paid for.
 */
export function unpaidUnits(
  requests: UnpaidRequest[],
  stints: Stint[],
  month: { first: string; last: string },
  calendar: Calendar,
): number {
  const employed = datesBetween(month.first, month.last).filter((d) =>
    stints.some((s) => s.joinedOn <= d && (!s.leftOn || d <= s.leftOn)),
  );
  const working = new Set(employed.filter((d) => isWorkingDay(d, calendar)));
  const covered = new Set<string>();
  let units = 0;
  for (const r of requests) {
    const all = datesBetween(r.fromDate, r.toDate);
    const inside = all.filter((d) => employed.includes(d));
    const counted = r.countNonWorking
      ? inside
      : inside.filter((d) => working.has(d));
    if (!counted.length) continue;
    // A request wholly inside keeps what it was granted for (half days, hours); a cut one is counted again.
    const whole =
      inside.length === all.length
        ? r.units
        : countLeaveUnits(
            inside[0],
            inside[inside.length - 1],
            false,
            calendar,
            r.countNonWorking,
          );
    units += whole;
    if (whole >= counted.length * LEAVE_UNITS_PER_DAY)
      for (const d of counted) covered.add(d);
  }
  const allMissed =
    working.size > 0 && [...working].every((d) => covered.has(d));
  return allMissed ? daysInclusive(month) * LEAVE_UNITS_PER_DAY : units;
}

const daysInclusive = (month: { first: string; last: string }): number =>
  datesBetween(month.first, month.last).length;
