import { sql } from 'drizzle-orm';

/** A row of ac_bank_matches (aliased `m`) that stands: not an undo, and not undone. */
export const liveMatch = sql`m.reversal_of_id IS NULL AND NOT EXISTS (SELECT 1 FROM ac_bank_matches r WHERE r.reversal_of_id = m.id)`;
