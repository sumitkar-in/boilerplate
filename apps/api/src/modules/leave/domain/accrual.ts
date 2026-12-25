/** A stretch of employment; no `leftOn` means still employed. */
export type Stint = { joinedOn: string; leftOn: string | null };
export type Period = { key: string; first: string; last: string };

const DAY_MS = 86_400_000;
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const daysFrom = (from: string, to: string) =>
  Math.floor((time(to) - time(from)) / DAY_MS) + 1;

/** The first day of the month `offset` months into a leave year. */
export const monthStart = (year: number, startMonth: number, offset: number) =>
  iso(Date.UTC(year, startMonth - 1 + offset, 1));

export function monthsOfYear(year: number, startMonth: number): Period[] {
  return Array.from({ length: 12 }, (_, i) => {
    const first = monthStart(year, startMonth, i);
    const last = iso(time(monthStart(year, startMonth, i + 1)) - DAY_MS);
    return { key: first.slice(0, 7), first, last };
  });
}

/** Twelve shares of the annual figure that add back to it exactly. */
export const monthlyShare = (annualUnits: number, index: number): number =>
  Math.floor((annualUnits * (index + 1)) / 12) -
  Math.floor((annualUnits * index) / 12);

function employedDays(stints: Stint[], period: Period): number {
  return stints.reduce((sum, s) => {
    const from = s.joinedOn > period.first ? s.joinedOn : period.first;
    const to = s.leftOn && s.leftOn < period.last ? s.leftOn : period.last;
    return sum + (from > to ? 0 : daysFrom(from, to));
  }, 0);
}

/** A full period earns the whole amount; a part one is rounded here, once. */
export function prorate(
  units: number,
  stints: Stint[],
  period: Period,
  roundingUnits: number,
): number {
  const worked = employedDays(stints, period);
  const total = daysFrom(period.first, period.last);
  if (worked >= total) return units;
  return Math.round((units * worked) / total / roundingUnits) * roundingUnits;
}

/** What survives the year end and what lapses. A negative balance does neither. */
export function closeYear(available: number, carryForwardMax: number) {
  const left = Math.max(available, 0);
  const carried = Math.min(left, carryForwardMax);
  return { carried, expired: left - carried };
}

/** Carried leave still unused at the cut-off. Leave taken before it counts against the carried amount first. */
export const lapsedCarry = (carried: number, takenBefore: number): number =>
  Math.max(carried - takenBefore, 0);
