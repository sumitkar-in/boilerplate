const DAY = 86_400_000;
const WEEK_DAYS = 7;

/** Units sold per week, oldest first; the last week ends on `today`. Returns come off the week they happen. */
export function weeklyUnits(
  sales: ReadonlyArray<{ date: string; units: number }>,
  today: string,
  weeks: number,
): number[] {
  const totals = new Array<number>(weeks).fill(0);
  for (const s of sales) {
    const age = Math.floor(
      (Date.parse(today) - Date.parse(s.date)) / DAY / WEEK_DAYS,
    );
    if (age >= 0 && age < weeks) totals[weeks - 1 - age] += s.units;
  }
  return totals.map((t) => Math.max(0, t));
}

/** A weighted average of the weeks, the newest weighing most, so a trend shows without one week ruling it. */
export function forecastPerWeek(weeks: readonly number[]): number {
  const weight = (weeks.length * (weeks.length + 1)) / 2;
  if (weight === 0) return 0;
  return weeks.reduce((sum, units, i) => sum + units * (i + 1), 0) / weight;
}

export type Advice = {
  perWeek: number;
  /** Days the stock lasts at that rate; nothing when nothing sells. */
  daysLeft: number | null;
  suggestedOrder: number;
  flag: 'reorder' | 'not-selling' | 'ok';
};

export function advise(
  weeks: readonly number[],
  onHand: number,
  reorderLevel: number | null,
  plan: { coverDays: number; leadDays: number },
): Advice {
  const perWeek = forecastPerWeek(weeks);
  const perDay = perWeek / WEEK_DAYS;
  const daysLeft = perDay > 0 ? Math.max(0, onHand) / perDay : null;
  const low =
    (daysLeft !== null && daysLeft < plan.leadDays) ||
    (reorderLevel !== null && onHand <= reorderLevel);
  // Enough for the delivery wait and the cover period, never less than what the reorder level asks.
  const target = Math.max(
    perDay * (plan.leadDays + plan.coverDays),
    reorderLevel ?? 0,
  );
  const suggestedOrder = low ? Math.max(0, Math.ceil(target - onHand)) : 0;
  const idle = weeks.every((w) => w === 0) && onHand > 0;
  return {
    perWeek: Math.round(perWeek * 100) / 100,
    daysLeft: daysLeft === null ? null : Math.floor(daysLeft),
    suggestedOrder,
    flag: suggestedOrder > 0 ? 'reorder' : idle ? 'not-selling' : 'ok',
  };
}

export type BillFact = {
  id: string;
  number: string;
  date: string;
  partyId: string | null;
  totalMinor: bigint;
  discountMinor: bigint;
  cashierId: string | null;
  returnedOn: string | null;
};

export type Unusual = {
  kind:
    'large-discount' | 'large-bill' | 'possible-duplicate' | 'same-day-return';
  date: string;
  number: string;
  totalMinor: string;
};

function median(values: readonly bigint[]): bigint {
  const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sorted[Math.floor(sorted.length / 2)] ?? 0n;
}

/** Bills worth a second look. A flag is a reason to check, not a finding of wrongdoing. */
export function unusualBills(
  bills: readonly BillFact[],
  rules: {
    discountPercent: number;
    largeBillTimes: number;
    minBills: number;
  },
): Unusual[] {
  const usual = median(bills.map((b) => b.totalMinor));
  const enough = bills.length >= rules.minBills;
  const seen = new Map<string, number>();
  const key = (b: BillFact) => `${b.partyId}:${b.date}:${b.totalMinor}`;
  for (const b of bills)
    if (b.partyId) seen.set(key(b), (seen.get(key(b)) ?? 0) + 1);

  const out: Unusual[] = [];
  for (const b of bills) {
    const flag = (kind: Unusual['kind']) =>
      out.push({
        kind,
        date: b.date,
        number: b.number,
        totalMinor: b.totalMinor.toString(),
      });
    const beforeDiscount = b.totalMinor + b.discountMinor;
    if (b.discountMinor * 100n > beforeDiscount * BigInt(rules.discountPercent))
      flag('large-discount');
    if (enough && b.totalMinor > usual * BigInt(rules.largeBillTimes))
      flag('large-bill');
    if (b.partyId && seen.get(key(b))! > 1) flag('possible-duplicate');
    if (b.returnedOn === b.date && b.totalMinor > usual)
      flag('same-day-return');
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
}

/** Cashiers whose returns are a large share of what they sold. */
export function heavyReturners(
  sold: ReadonlyMap<string, bigint>,
  returned: ReadonlyMap<string, bigint>,
  percent: number,
) {
  return [...returned]
    .filter(
      ([id, back]) => back * 100n > (sold.get(id) ?? 0n) * BigInt(percent),
    )
    .map(([cashierId, back]) => ({
      cashierId,
      soldMinor: (sold.get(cashierId) ?? 0n).toString(),
      returnedMinor: back.toString(),
    }));
}
