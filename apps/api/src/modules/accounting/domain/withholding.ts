import { div, money, currency, round } from '../../../core/money';

export interface WithholdingRule {
  rateBp: number;
  /** A single document above this is liable. */
  singleThresholdMinor: bigint | null;
  /** The year's total with the party above this is liable. */
  annualThresholdMinor: bigint | null;
  /** Only what is above the annual threshold is taxed, not the whole amount. */
  excessOnly: boolean;
}

/** The first day of the financial year holding `date`, for a year starting in `startMonth` (1 to 12). */
export function yearStart(date: string, startMonth: number): string {
  const [year, month] = date.split('-').map(Number);
  const from = month >= startMonth ? year : year - 1;
  return `${from}-${String(startMonth).padStart(2, '0')}-01`;
}

/**
 * The base that is liable now. `earlier` is what the year already holds with this party and `taxed` how much
 * of it has had tax: once the threshold is crossed, amounts let through before are caught up.
 */
export function liableBase(
  rule: WithholdingRule,
  base: bigint,
  earlier: bigint,
  taxed: bigint,
): bigint {
  const { singleThresholdMinor: single, annualThresholdMinor: annual } = rule;
  if (single === null && annual === null) return base;
  const total = earlier + base;
  if (annual !== null && total > annual) {
    const due = rule.excessOnly ? total - annual : total;
    return due > taxed ? due - taxed : 0n;
  }
  return single !== null && base > single ? base : 0n;
}

/** The rate for a party: a missing PAN raises it to the section's higher rate, never lowers it. */
export const rateFor = (
  rule: { rateBp: number; noPanRateBp: number | null },
  hasPan: boolean,
): number =>
  hasPan ? rule.rateBp : Math.max(rule.rateBp, rule.noPanRateBp ?? 0);

/** The tax on the liable parts, each at its own rate, rounded once to the nearest `roundTo` minor units. */
export function withheld(
  parts: ReadonlyArray<{ base: bigint; rateBp: number }>,
  code: string,
  roundTo = 1n,
): bigint {
  const total = parts.reduce((s, p) => s + p.base * BigInt(p.rateBp), 0n);
  const units = div(money(total, currency(code)), 10_000n * roundTo);
  return round(units, 'HALF_UP').minor * roundTo;
}
