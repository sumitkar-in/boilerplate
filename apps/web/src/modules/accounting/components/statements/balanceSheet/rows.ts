import type { StatementGroup, StatementSection } from "../../../api/statements";

export type StatementRow = {
  id: string;
  label: string;
  depth: number;
  minor: string;
  ledgerId?: string;
};

const walk = (g: StatementGroup, depth: number, out: StatementRow[]) => {
  out.push({ id: g.id, label: g.name, depth, minor: g.amountMinor });
  for (const l of g.ledgers) {
    out.push({
      id: l.id,
      label: `${l.code} ${l.name}`,
      depth: depth + 1,
      minor: l.amountMinor,
      ledgerId: l.id,
    });
  }
  for (const c of g.children) walk(c, depth + 1, out);
};

/** A section as a flat list, groups before their ledgers and child groups, in report order. */
export function flattenSection(section: StatementSection): StatementRow[] {
  const out: StatementRow[] = [];
  for (const g of section.groups) walk(g, 0, out);
  return out;
}

export type ComparativeRow = {
  id: string;
  label: string;
  depth: number;
  ledgerId?: string;
  current: bigint;
  earlier: bigint;
};

/**
 * Lines up two dates row by row. Rows that exist on one date only are kept, with zero on the other,
 * so a ledger that was opened or emptied between the dates still shows.
 */
export function compareRows(
  current: StatementRow[],
  earlier: StatementRow[],
): ComparativeRow[] {
  const before = new Map(earlier.map((r) => [r.id, r]));
  const seen = new Set<string>();
  const rows: ComparativeRow[] = current.map((r) => {
    seen.add(r.id);
    return {
      id: r.id,
      label: r.label,
      depth: r.depth,
      ledgerId: r.ledgerId,
      current: BigInt(r.minor),
      earlier: BigInt(before.get(r.id)?.minor ?? "0"),
    };
  });
  for (const r of earlier) {
    if (seen.has(r.id)) continue;
    rows.push({
      id: r.id,
      label: r.label,
      depth: r.depth,
      ledgerId: r.ledgerId,
      current: 0n,
      earlier: BigInt(r.minor),
    });
  }
  return rows;
}
