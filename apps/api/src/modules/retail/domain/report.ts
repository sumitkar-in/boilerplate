export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

/** The first day of the period a date falls in; weeks start on Monday, months read as YYYY-MM. */
export function periodKey(date: string, period: Period): string {
  if (period === 'day') return date;
  if (period === 'month') return date.slice(0, 7);
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** One line sold, bought or taken back; a return carries negative figures. */
export type Fact = {
  key: string;
  /** The bill or purchase, counted once however many lines; empty on a return. */
  doc: string;
  quantity: bigint;
  net: bigint;
  tax: bigint;
  cost: bigint;
};

export type Group = Omit<Fact, 'doc'> & { documents: number };

export function group(facts: readonly Fact[]): Group[] {
  const out = new Map<string, Group & { seen: Set<string> }>();
  for (const f of facts) {
    let g = out.get(f.key);
    if (!g) {
      g = {
        key: f.key,
        documents: 0,
        quantity: 0n,
        net: 0n,
        tax: 0n,
        cost: 0n,
        seen: new Set(),
      };
      out.set(f.key, g);
    }
    if (f.doc) g.seen.add(f.doc);
    g.quantity += f.quantity;
    g.net += f.net;
    g.tax += f.tax;
    g.cost += f.cost;
  }
  return [...out.values()].map(({ seen, ...g }) => ({
    ...g,
    documents: seen.size,
  }));
}
