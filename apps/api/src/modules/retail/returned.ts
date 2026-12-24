import { inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { retailReturn } from './entities/retail';

/** How much of each bill or purchase has been returned item by item; absent when nothing was. */
export async function returnedMinor(
  db: NodePgDatabase,
  sourceIds: string[],
): Promise<Map<string, bigint>> {
  if (sourceIds.length === 0) return new Map();
  const rows = await db
    .select({
      sourceId: retailReturn.sourceId,
      total: sql<string>`sum(${retailReturn.totalMinor})::text`,
    })
    .from(retailReturn)
    .where(inArray(retailReturn.sourceId, sourceIds))
    .groupBy(retailReturn.sourceId);
  return new Map(rows.map((r) => [r.sourceId, BigInt(r.total)]));
}
