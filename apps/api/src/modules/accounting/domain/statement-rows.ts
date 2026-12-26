/** A statement as flat rows, so one table and one export serve every layout. */
export interface StatementRow {
  kind: 'heading' | 'line' | 'total' | 'memo';
  /** A fixed label, translated by whoever shows it. */
  key?: string;
  /** A name from the books: a ledger, a group or a schedule line. */
  name?: string;
  amounts?: bigint[];
}

/** A row's amount in one column, before the columns are put side by side. */
export interface ColumnEntry {
  section: string;
  id: string;
  key?: string;
  name?: string;
  amount: bigint;
}

/** Each section's rows from every column side by side; a row missing from a column is zero there. */
export function mergeColumns(
  columns: readonly ColumnEntry[][],
  section: string,
): StatementRow[] {
  const rows = new Map<string, StatementRow>();
  columns.forEach((entries, i) => {
    for (const e of entries.filter((x) => x.section === section)) {
      const row = rows.get(e.id) ?? {
        kind: 'line' as const,
        key: e.key,
        name: e.name,
        amounts: Array<bigint>(columns.length).fill(0n),
      };
      row.amounts![i] += e.amount;
      rows.set(e.id, row);
    }
  });
  return [...rows.values()];
}

export const sumRows = (
  rows: readonly StatementRow[],
  columns: number,
): bigint[] =>
  rows.reduce(
    (total, r) => total.map((v, i) => v + r.amounts![i]),
    Array<bigint>(columns).fill(0n),
  );
