import { assertRange } from './reports';
import {
  periodColumns,
  yearEarlier,
  type ColumnInterval,
  type Period,
} from './period-columns';

export class ReportColumnsError extends Error {}

export type ReportColumn = Partial<Period> & { previous: boolean };

export interface ColumnRequest {
  from?: string;
  to?: string;
  interval?: ColumnInterval;
  compare?: 'previous-year';
}

/** The whole range or a column a period, followed by the same columns a year earlier when asked. */
export function reportColumns(
  q: ColumnRequest,
  fiscalStart: number,
  max: number,
): ReportColumn[] {
  // A reversed range would otherwise cut into no columns at all and read as an empty, balanced statement.
  assertRange(q.from, q.to);
  const bounded = q.from && q.to ? { from: q.from, to: q.to } : null;
  if ((q.interval || q.compare) && !bounded)
    throw new ReportColumnsError(
      'Columns and comparisons need both a from and a to date',
    );
  const periods: Partial<Period>[] =
    q.interval && bounded
      ? periodColumns(bounded, q.interval, fiscalStart, max)
      : [{ from: q.from, to: q.to }];
  const current = periods.map((p) => ({ ...p, previous: false }));
  if (!q.compare) return current;
  return [
    ...current,
    ...periods.map((p) => ({
      from: yearEarlier(p.from!),
      to: yearEarlier(p.to!),
      previous: true,
    })),
  ];
}
