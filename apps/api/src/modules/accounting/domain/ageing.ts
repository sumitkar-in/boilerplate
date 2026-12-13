import { assertRealDate, PeriodLockError } from './period-lock';

export class AgeingError extends Error {}

/** The edges a tenant gets until it sets its own. The one place this default is declared. */
export const DEFAULT_EDGES = [30, 60, 90] as const;
/** At most this many edges, each a whole number of days from 1 to this many. */
export const MAX_EDGES = 6;
export const MAX_EDGE_DAYS = 3650;

/** Days from `from` to `to` (both real YYYY-MM-DD dates); positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  const t = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((t(to) - t(from)) / 86_400_000);
}

/** Bucket edges as days past due, ascending, positive: [30, 60, 90] gives 1-30, 31-60, 61-90 and 90+. */
export function validateEdges(edges: readonly number[]): number[] {
  if (
    edges.length === 0 ||
    edges.length > MAX_EDGES ||
    edges.some((e) => !Number.isInteger(e) || e < 1 || e > MAX_EDGE_DAYS) ||
    edges.some((e, i) => i > 0 && e <= edges[i - 1])
  ) {
    throw new AgeingError(
      `Edges must be 1 to ${MAX_EDGES} ascending whole numbers of days, each from 1 to ${MAX_EDGE_DAYS}`,
    );
  }
  return [...edges];
}

/** Edges from a request's comma list; with none given, the tenant's own edges, else the default. */
export function parseEdges(
  raw?: string,
  fallback: readonly number[] = DEFAULT_EDGES,
): number[] {
  if (raw === undefined || raw === '') return [...fallback];
  return validateEdges(raw.split(',').map((s) => Number(s.trim())));
}

/** Labels for the buckets, in order: current (not yet due), then one per edge, then the open-ended last. */
export function bucketLabels(edges: readonly number[]): string[] {
  const labels = ['current'];
  let prev = 0;
  for (const e of edges) {
    labels.push(`${prev + 1}-${e}`);
    prev = e;
  }
  labels.push(`${prev}+`);
  return labels;
}

/** Index into bucketLabels for a bill due on `dueDate`, as of `asOf`. A bill due today is still current. */
export function bucketIndex(
  dueDate: string,
  asOf: string,
  edges: readonly number[],
): number {
  const pastDue = daysBetween(dueDate, asOf);
  if (pastDue <= 0) return 0;
  for (let i = 0; i < edges.length; i++) if (pastDue <= edges[i]) return i + 1;
  return edges.length + 1;
}

export interface AgeingBill {
  partyId: string;
  dueDate: string;
  outstanding: bigint;
}

export interface AgeingRow {
  partyId: string;
  buckets: bigint[];
  total: bigint;
}

/** Sums outstanding per party into the buckets; the grand total row is computed last. */
export function ageBills(
  bills: readonly AgeingBill[],
  asOf: string,
  edges: readonly number[],
): { rows: AgeingRow[]; totals: bigint[]; total: bigint } {
  try {
    assertRealDate(asOf, 'asOf');
  } catch (e) {
    if (e instanceof PeriodLockError) throw new AgeingError(e.message);
    throw e;
  }
  const width = edges.length + 2;
  const byParty = new Map<string, AgeingRow>();
  const totals = Array<bigint>(width).fill(0n);
  for (const b of bills) {
    if (b.outstanding <= 0n) continue;
    let row = byParty.get(b.partyId);
    if (!row) {
      row = {
        partyId: b.partyId,
        buckets: Array<bigint>(width).fill(0n),
        total: 0n,
      };
      byParty.set(b.partyId, row);
    }
    const i = bucketIndex(b.dueDate, asOf, edges);
    row.buckets[i] += b.outstanding;
    row.total += b.outstanding;
    totals[i] += b.outstanding;
  }
  return {
    rows: [...byParty.values()],
    totals,
    total: totals.reduce((a, x) => a + x, 0n),
  };
}
