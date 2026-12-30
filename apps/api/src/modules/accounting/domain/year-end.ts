import { MAX_LINES } from './voucher';

/** A broken year-end rule; the service maps it to 400. */
export class YearEndError extends Error {}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || iso(d) !== s)
    throw new YearEndError(`${s} is not a date`);
  return d;
};

export interface FiscalYear {
  start: string;
  end: string;
}

/** The fiscal year that holds `date`, for a year that starts on the first of `startMonth` (1 to 12). */
/** The year starts in January until a tenant says otherwise. */
export const CALENDAR_YEAR_START = 1;

export function fiscalYearOf(date: string, startMonth: number): FiscalYear {
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12)
    throw new YearEndError('The first month of the year must be 1 to 12');
  const d = parse(date);
  const startYear =
    d.getUTCMonth() + 1 >= startMonth
      ? d.getUTCFullYear()
      : d.getUTCFullYear() - 1;
  const start = new Date(Date.UTC(startYear, startMonth - 1, 1));
  const end = new Date(Date.UTC(startYear + 1, startMonth - 1, 0));
  return { start: iso(start), end: iso(end) };
}

/** The fiscal year that ends right after `end`, so closes run one year after another. */
export function nextYearEnd(end: string, startMonth: number): string {
  const d = parse(end);
  d.setUTCDate(d.getUTCDate() + 1);
  return fiscalYearOf(iso(d), startMonth).end;
}

/**
 * A year can be closed once it has ended, on its last day, and only after the previous close: years are
 * closed in order, so retained earnings always carry the earlier results.
 */
export function assertCloseable(input: {
  yearEnd: string;
  startMonth: number;
  today: string;
  lastClosedEnd: string | null;
  /** The earliest date with income or expense in it, when there is any. */
  firstActivity?: string | null;
}): FiscalYear {
  const year = fiscalYearOf(input.yearEnd, input.startMonth);
  if (year.end !== input.yearEnd)
    throw new YearEndError(
      `${input.yearEnd} is not the last day of a fiscal year: the year ends on ${year.end}`,
    );
  if (input.yearEnd >= input.today)
    throw new YearEndError('The year has not ended yet');
  if (input.lastClosedEnd && input.yearEnd <= input.lastClosedEnd)
    throw new YearEndError('This year, or a later one, is already closed');
  const due = input.lastClosedEnd
    ? nextYearEnd(input.lastClosedEnd, input.startMonth)
    : input.firstActivity
      ? fiscalYearOf(input.firstActivity, input.startMonth).end
      : input.yearEnd;
  if (input.yearEnd > due)
    throw new YearEndError(
      `Years are closed in order: close the year ending ${due} first`,
    );
  return year;
}

export interface NetRow {
  ledgerId: string;
  /** Debit minus credit of an income or expense ledger as of the year end. */
  net: bigint;
}

export interface ClosingLine {
  ledgerId: string;
  side: 'debit' | 'credit';
  minor: bigint;
}

/**
 * The lines that zero each income and expense ledger and move their sum into retained earnings: a profit
 * credits it, a loss debits it. Ledgers already at zero are left out. Empty when nothing is to close.
 */
export function closingLines(
  rows: readonly NetRow[],
  retainedEarningsLedgerId: string,
): ClosingLine[] {
  const lines: ClosingLine[] = [];
  let total = 0n;
  for (const r of rows) {
    if (r.net === 0n) continue;
    total += r.net;
    lines.push(
      r.net > 0n
        ? { ledgerId: r.ledgerId, side: 'credit', minor: r.net }
        : { ledgerId: r.ledgerId, side: 'debit', minor: -r.net },
    );
  }
  if (lines.length === 0) return [];
  if (total !== 0n)
    lines.push(
      total > 0n
        ? { ledgerId: retainedEarningsLedgerId, side: 'debit', minor: total }
        : { ledgerId: retainedEarningsLedgerId, side: 'credit', minor: -total },
    );
  return lines;
}

/** The closing journals of one branch: as many as the line limit of a voucher needs, each balanced by itself. */
export function closingJournals(
  rows: readonly NetRow[],
  retainedEarningsLedgerId: string,
): ClosingLine[][] {
  const live = rows.filter((r) => r.net !== 0n);
  // One line of each is kept for retained earnings.
  const size = MAX_LINES - 1;
  const journals: ClosingLine[][] = [];
  for (let i = 0; i < live.length; i += size)
    journals.push(
      closingLines(live.slice(i, i + size), retainedEarningsLedgerId),
    );
  return journals;
}
