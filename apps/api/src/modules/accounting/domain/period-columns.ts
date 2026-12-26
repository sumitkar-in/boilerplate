export const COLUMN_INTERVALS = ['month', 'quarter', 'year'] as const;
export type ColumnInterval = (typeof COLUMN_INTERVALS)[number];

export interface Period {
  from: string;
  to: string;
}

export class TooManyColumnsError extends Error {}

const MONTHS: Record<ColumnInterval, number> = {
  month: 1,
  quarter: 3,
  year: 12,
};
const iso = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
const parts = (date: string) =>
  date.split('-').map(Number) as [number, number, number];

/** `from` to `to` cut into months, or fiscal quarters or years; the first and last column are clipped. */
export function periodColumns(
  range: Period,
  interval: ColumnInterval,
  fiscalYearStartMonth: number,
  max: number,
): Period[] {
  const size = MONTHS[interval];
  const [year, month] = parts(range.from);
  // Months since year 0, moved back to where the column holding `from` starts.
  const first = year * 12 + month - 1;
  let start =
    first - ((((first - (fiscalYearStartMonth - 1)) % size) + size) % size);
  const columns: Period[] = [];
  for (;;) {
    const from = iso(Math.floor(start / 12), start % 12, 1);
    if (from > range.to) return columns;
    const end = start + size;
    const to = iso(Math.floor(end / 12), end % 12, 0);
    if (columns.length === max)
      throw new TooManyColumnsError(
        `More than ${max} columns: shorten the range`,
      );
    columns.push({
      from: from < range.from ? range.from : from,
      to: to > range.to ? range.to : to,
    });
    start = end;
  }
}

/** The same date a year earlier; a month end stays a month end, so February is whole in both years. */
export function yearEarlier(date: string): string {
  const [year, month, day] = parts(date);
  const isMonthEnd = iso(year, month - 1, day + 1).endsWith('-01');
  return isMonthEnd ? iso(year - 1, month, 0) : iso(year - 1, month - 1, day);
}
