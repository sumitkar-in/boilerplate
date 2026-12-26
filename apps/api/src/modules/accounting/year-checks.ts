import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

export type YearWarnings = {
  unreconciledLines: number;
  /** What is left on the opening balance ledger; nil once the opening entries are complete. */
  openingDifferenceMinor: string;
};

/** Things worth looking at before a year is closed. They warn; they do not block. */
export async function yearWarnings(
  db: NodePgDatabase,
  year: { start: string; end: string },
): Promise<YearWarnings> {
  const lines = await db.execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM ac_bank_statement_lines l
    WHERE l.line_date BETWEEN ${year.start} AND ${year.end}
      AND NOT EXISTS (
        SELECT 1 FROM ac_bank_matches m
        WHERE m.statement_line_id = l.id AND m.reversal_of_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM ac_bank_matches r WHERE r.reversal_of_id = m.id))`);
  const opening = await db.execute<{ net: string }>(sql`
    SELECT coalesce(sum(l.debit_minor - l.credit_minor), 0)::text AS net
    FROM ac_voucher_lines l
    JOIN ac_vouchers v ON v.id = l.voucher_id
    JOIN ac_system_ledgers s ON s.ledger_id = l.ledger_id AND s.role = 'opening_balance'
    WHERE v.voucher_date <= ${year.end}`);
  return {
    unreconciledLines: lines.rows[0].n,
    openingDifferenceMinor: opening.rows[0].net,
  };
}
