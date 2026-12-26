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

const daysInYear = (year: number): number =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;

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
  /** Straight line after an impairment: what is left is spread from this day over the remaining life. */
  rebasedFrom?: string | null;
  rebasedMinor?: bigint;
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
 * of all periods add up to exactly cost less salvage. Written down value is the opening book value times the
 * yearly rate for the days in the period; each amount is rounded once, and the book value never goes below
 * salvage. Returns nil before the start, after the end of life or when nothing is left to depreciate.
 */
export function depreciationFor(
  a: DepreciableAsset,
  periodEnd: string,
  mode: RoundingMode,
): bigint {
  const from = a.depreciatedThrough
    ? iso(new Date(parse(a.depreciatedThrough).getTime() + DAY_MS))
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

  const days = daysBetween(first, periodEnd) + 1;
  const year = parse(periodEnd).getUTCFullYear();
  const opening = a.costMinor - a.depreciatedMinor;
  const share = new Rational(
    BigInt(a.rateBp!) * BigInt(days),
    BP_SCALE * BigInt(daysInYear(year)),
  );
  const raw = round(mul(money(opening, a.currency), share), mode).minor;
  return raw > room ? room : raw;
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
