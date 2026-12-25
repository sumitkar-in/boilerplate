/** Spreadsheet rows, one per voucher line, gathered into vouchers by their reference. */
export interface DraftRow {
  line: number;
  raw: Record<string, string>;
}

export interface DraftGroup {
  reference: string;
  rows: DraftRow[];
}

const SHARED = ['date', 'type', 'narration'] as const;

/** Rows of one reference must agree on date and type; narration is read from the first row that has one. */
export function groupDraftRows(rows: DraftRow[]): {
  groups: DraftGroup[];
  errors: Array<{ line: number; message: string }>;
} {
  const groups = new Map<string, DraftGroup>();
  const errors: Array<{ line: number; message: string }> = [];
  for (const row of rows) {
    const reference = row.raw.reference;
    if (!reference) {
      errors.push({ line: row.line, message: 'reference is required' });
      continue;
    }
    const key = reference.toLowerCase();
    const group = groups.get(key) ?? { reference, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  for (const [key, group] of groups) {
    const clash = SHARED.slice(0, 2).find(
      (f) => new Set(group.rows.map((r) => r.raw[f]?.toLowerCase())).size > 1,
    );
    if (!clash) continue;
    errors.push({
      line: group.rows[0].line,
      message: `Lines of ${group.reference} have different ${clash}s`,
    });
    groups.delete(key);
  }
  return { groups: [...groups.values()], errors };
}
