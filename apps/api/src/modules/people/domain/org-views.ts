export type Person = {
  id: string;
  name: string;
  managerId: string | null;
};
export type ChartRow<P extends Person> = P & { depth: number };

/**
 * The reporting tree as rows with a depth, managers before their reports. Someone whose manager is not in the
 * list (left, or hidden from the caller) starts a tree. A reporting cycle is opened at its first member, so
 * nobody goes missing.
 */
export function orgRows<P extends Person>(people: readonly P[]): ChartRow<P>[] {
  const ids = new Set(people.map((p) => p.id));
  const reports = new Map<string, P[]>();
  const roots: P[] = [];
  for (const p of people) {
    if (p.managerId && ids.has(p.managerId) && p.managerId !== p.id)
      reports.set(p.managerId, [...(reports.get(p.managerId) ?? []), p]);
    else roots.push(p);
  }
  const seen = new Set<string>();
  const out: ChartRow<P>[] = [];
  const walk = (start: P) => {
    const stack = [{ person: start, depth: 0 }];
    while (stack.length) {
      const { person, depth } = stack.pop()!;
      if (seen.has(person.id)) continue;
      seen.add(person.id);
      out.push({ ...person, depth });
      for (const r of [...(reports.get(person.id) ?? [])].reverse())
        stack.push({ person: r, depth: depth + 1 });
    }
  };
  roots.forEach(walk);
  people.forEach((p) => !seen.has(p.id) && walk(p));
  return out;
}

export type Stint = { joinedOn: string; leftOn: string | null };

/** The last day of each of the `months` months up to today; the current month counts as of today. */
export function monthEnds(today: string, months: number): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: months }, (_, i) => {
    const back = months - 1 - i;
    if (back === 0) return today;
    const end = new Date(Date.UTC(year, month - back, 0));
    return end.toISOString().slice(0, 10);
  });
}

/** As in `employmentStatus`, someone has left on the leaving date itself. */
export const employedOn = (stint: Stint, day: string) =>
  stint.joinedOn <= day && (stint.leftOn === null || stint.leftOn > day);

export const monthlyHeadcount = (
  stints: readonly Stint[],
  today: string,
  months: number,
) =>
  monthEnds(today, months).map((day) => ({
    month: day.slice(0, 7),
    count: stints.filter((s) => employedOn(s, day)).length,
  }));

/** How many rows carry each value of a key; rows without one are counted under an empty id. */
export function countBy<T>(
  rows: readonly T[],
  key: (row: T) => string | null | undefined,
) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const value = key(row);
    const id = typeof value === 'string' ? value : '';
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}
