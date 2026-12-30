import type { DepreciationMethod } from '@boilerplate/contracts';
import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';

/** A broken asset rule; the service maps it to 400. */
export class AssetRuleError extends Error {}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS_PER_YEAR = 12;
const BP_SCALE = 10_000n;

const parse = (date: string): Date => {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date)
    throw new AssetRuleError(`${date} is not a date`);
  return d;
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Whole days from `from` to `to` (to − from); negative when `to` is earlier. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((parse(to).getTime() - parse(from).getTime()) / DAY_MS);

/** The same day `months` later; a day that does not exist there (31 Jan + 1 month) falls on the month's last day. */
export function addMonths(date: string, months: number): string {
  const d = parse(date);
  const target = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1),
  );
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return iso(target);
}

const addDays = (date: string, days: number): string =>
  iso(new Date(parse(date).getTime() + days * DAY_MS));

/** The first day of the financial year holding `date`. */
const yearStart = (date: string, startMonth: number): string => {
  const [year, month] = date.split('-').map(Number);
  const from = month >= startMonth ? year : year - 1;
  return `${from}-${String(startMonth).padStart(2, '0')}-01`;
};

export interface DepreciableAsset {
  method: DepreciationMethod;
  costMinor: bigint;
  salvageMinor: bigint;
  /** The day depreciation starts, counted in. */
  startDate: string;
  /** Straight line: how long it lasts. */
  lifeMonths: number | null;
  /** Written-down value: the yearly rate, in basis points. */
  rateBp: number | null;
  /** Already booked, from earlier runs. */
  depreciatedMinor: bigint;
  /** The last day already depreciated, or null for none yet. */
  depreciatedThrough: string | null;
  currency: CurrencyCode;
  /** After an impairment, depreciation is worked out afresh from this day. */
  rebasedFrom?: string | null;
  /** Depreciation already taken on the day it is worked out from. */
  rebasedMinor?: bigint;
  /** The month the financial year starts in: written down value is charged on the value at its first day. */
  yearStartMonth: number;
}

export function validateAsset(a: {
  method: DepreciationMethod;
  costMinor: bigint;
  salvageMinor: bigint;
  lifeMonths: number | null;
  rateBp: number | null;
}): void {
  if (a.costMinor <= 0n) throw new AssetRuleError('The cost must be positive');
  if (a.salvageMinor < 0n || a.salvageMinor > a.costMinor)
    throw new AssetRuleError(
      'The salvage value must be between nil and the cost',
    );
  if (a.method === 'slm' && !(a.lifeMonths && a.lifeMonths > 0))
    throw new AssetRuleError('Straight line needs a life in months');
  if (
    a.method === 'wdv' &&
    !(a.rateBp && a.rateBp > 0 && a.rateBp <= Number(BP_SCALE))
  )
    throw new AssetRuleError(
      'Written down value needs a yearly rate between 0 and 100%',
    );
}

/**
 * Depreciation for the days from the day after the last run (or the start date) through `periodEnd`.
 * Straight line is the share of the days of its life that have passed, taken from the total so the amounts
 * of all periods add up to exactly cost less salvage. Written down value is the book value at the start of the
 * financial year times the yearly rate for the days gone in it, less what is booked, so monthly runs add up to
 * the yearly charge; the book value never goes below salvage. Returns nil before the start, after the end of life or when nothing is left to depreciate.
 */
export function depreciationFor(
  a: DepreciableAsset,
  periodEnd: string,
  mode: RoundingMode,
): bigint {
  const from = a.depreciatedThrough
    ? addDays(a.depreciatedThrough, 1)
    : a.startDate;
  const first = from > a.startDate ? from : a.startDate;
  if (periodEnd < first) return 0n;
  const depreciable = a.costMinor - a.salvageMinor;
  const room = depreciable - a.depreciatedMinor;
  if (room <= 0n) return 0n;

  if (a.method === 'slm') {
    const base = a.rebasedFrom ?? a.startDate;
    const done = a.rebasedFrom ? (a.rebasedMinor ?? 0n) : 0n;
    const totalDays = BigInt(
      daysBetween(base, addMonths(a.startDate, a.lifeMonths!)),
    );
    if (totalDays <= 0n) return room;
    const elapsed = BigInt(daysBetween(base, periodEnd) + 1);
    const counted = elapsed > totalDays ? totalDays : elapsed;
    const target = done + ((depreciable - done) * counted) / totalDays;
    const amount = target - a.depreciatedMinor;
    return amount > 0n ? amount : 0n;
  }

  const target = writtenDownBy(a, periodEnd, mode);
  const amount = target - a.depreciatedMinor;
  if (amount <= 0n) return 0n;
  return amount > room ? room : amount;
}

/** All the written down value depreciation through `periodEnd`, one financial year after another. */
function writtenDownBy(
  a: DepreciableAsset,
  periodEnd: string,
  mode: RoundingMode,
): bigint {
  let from = a.rebasedFrom ?? a.startDate;
  let taken = a.rebasedMinor ?? 0n;
  while (from <= periodEnd) {
    const start = yearStart(from, a.yearStartMonth);
    const next = addMonths(start, MONTHS_PER_YEAR);
    const until = next > periodEnd ? addDays(periodEnd, 1) : next;
    const share = new Rational(
      BigInt(a.rateBp!) * BigInt(daysBetween(from, until)),
      BP_SCALE * BigInt(daysBetween(start, next)),
    );
    const left = money(a.costMinor - taken, a.currency);
    taken += round(mul(left, share), mode).minor;
    from = until;
  }
  return taken;
}

/** Months a yearly rate is quoted over, for screens that show a monthly figure. */
export const monthsPerYear = MONTHS_PER_YEAR;

export interface DisposalResult {
  bookValueMinor: bigint;
  gainLossMinor: bigint;
}

/** Book value is cost less what has been depreciated; the gain is proceeds above it, a loss is below. */
export function disposalResult(
  costMinor: bigint,
  depreciatedMinor: bigint,
  proceedsMinor: bigint,
): DisposalResult {
  if (proceedsMinor < 0n)
    throw new AssetRuleError('Proceeds cannot be negative');
  const bookValueMinor = costMinor - depreciatedMinor;
  return { bookValueMinor, gainLossMinor: proceedsMinor - bookValueMinor };
}

export interface JournalLine {
  ledgerId: string;
  side: 'debit' | 'credit';
  minor: bigint;
}

/** Disposal journal: the proceeds in, the accumulated depreciation and the cost out, the difference to gain or loss. */
export function disposalJournal(a: {
  costMinor: bigint;
  depreciatedMinor: bigint;
  proceedsMinor: bigint;
  assetLedgerId: string;
  accumulatedLedgerId: string;
  proceedsLedgerId: string;
  gainLossLedgerId: string;
}): JournalLine[] {
  const { gainLossMinor } = disposalResult(
    a.costMinor,
    a.depreciatedMinor,
    a.proceedsMinor,
  );
  const lines: JournalLine[] = [];
  if (a.proceedsMinor > 0n)
    lines.push({
      ledgerId: a.proceedsLedgerId,
      side: 'debit',
      minor: a.proceedsMinor,
    });
  if (a.depreciatedMinor > 0n)
    lines.push({
      ledgerId: a.accumulatedLedgerId,
      side: 'debit',
      minor: a.depreciatedMinor,
    });
  lines.push({ ledgerId: a.assetLedgerId, side: 'credit', minor: a.costMinor });
  if (gainLossMinor > 0n)
    lines.push({
      ledgerId: a.gainLossLedgerId,
      side: 'credit',
      minor: gainLossMinor,
    });
  if (gainLossMinor < 0n)
    lines.push({
      ledgerId: a.gainLossLedgerId,
      side: 'debit',
      minor: -gainLossMinor,
    });
  return lines;
}
