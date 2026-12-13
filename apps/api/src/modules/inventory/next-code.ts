import { sql } from 'drizzle-orm';
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { NumberingService } from '../../core/numbering';
import { ivSettings } from './entities/settings';

/**
 * The next generated code of a master, skipping codes a user has typed themselves. Call inside the
 * transaction that inserts the row, so a failed insert hands the number back.
 */
export async function nextCode(
  tx: NodePgDatabase,
  numbering: NumberingService,
  kind: 'category' | 'item',
  table: PgTable,
  column: AnyPgColumn,
): Promise<string> {
  const [settings] = await tx.select().from(ivSettings);
  const prefix =
    kind === 'category' ? settings.categoryPrefix : settings.itemPrefix;
  for (;;) {
    const { formatted } = await numbering.next(tx, `inventory.${kind}`, '', {
      prefix,
      padding: settings.codePadding,
    });
    const [taken] = await tx
      .select({ one: sql<number>`1` })
      .from(table)
      .where(sql`lower(${column}) = lower(${formatted})`)
      .limit(1);
    if (!taken) return formatted;
  }
}
