import { eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  retailBillLine,
  retailPurchaseLine,
  retailReturn,
  retailReturnLine,
} from './entities/retail';
import { scaledOrNil } from './domain/returns';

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

/** Bills or purchases whose every line has come back in full, judged by quantity: a free line counts too. */
export async function fullyReturned(
  db: NodePgDatabase,
  kind: 'sale' | 'purchase',
  sourceIds: string[],
): Promise<Set<string>> {
  if (sourceIds.length === 0) return new Set();
  const table = kind === 'sale' ? retailBillLine : retailPurchaseLine;
  const source =
    kind === 'sale' ? retailBillLine.billId : retailPurchaseLine.purchaseId;
  const lines = await db
    .select({ id: source, lineNo: table.lineNo, quantity: table.quantity })
    .from(table)
    .where(inArray(source, sourceIds));
  const back = await db
    .select({
      id: retailReturn.sourceId,
      lineNo: retailReturnLine.sourceLineNo,
      qty: sql<string>`trim_scale(sum(${retailReturnLine.quantity}::numeric))::text`,
    })
    .from(retailReturnLine)
    .innerJoin(retailReturn, eq(retailReturn.id, retailReturnLine.returnId))
    .where(inArray(retailReturn.sourceId, sourceIds))
    .groupBy(retailReturn.sourceId, retailReturnLine.sourceLineNo);
  const taken = new Map(
    back.map((r) => [`${r.id}:${r.lineNo}`, scaledOrNil(r.qty)]),
  );
  const open = new Set(
    lines
      .filter(
        (l) =>
          (taken.get(`${l.id}:${l.lineNo}`) ?? 0n) < scaledOrNil(l.quantity),
      )
      .map((l) => l.id),
  );
  return new Set(sourceIds.filter((id) => !open.has(id)));
}
