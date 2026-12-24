import { ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { retailReturn, retailReturnLine } from './entities/retail';
import { scaledOrNil } from './domain/returns';
import type { Share } from './return-math';
import { totalsOf } from './return-math';

export const hashOf = (v: unknown) =>
  createHash('sha256').update(JSON.stringify(v)).digest('hex');

export const returnToApi = (r: typeof retailReturn.$inferSelect) => ({
  ...r,
  subtotalMinor: r.subtotalMinor.toString(),
  taxMinor: r.taxMinor.toString(),
  totalMinor: r.totalMinor.toString(),
});

/** The stored return of a repeated request; the same key with a different request is refused. */
export async function replayOf(tx: NodePgDatabase, key: string, hash: string) {
  const [prior] = await tx
    .select()
    .from(retailReturn)
    .where(eq(retailReturn.idempotencyKey, key));
  if (!prior) return null;
  if (prior.requestHash !== hash)
    throw new ConflictException(
      'This idempotency key was used for a different return',
    );
  return { ...returnToApi(prior), replayed: true };
}

/** Scaled quantity already returned, per line of the bill or purchase. */
export async function returnedQuantities(db: NodePgDatabase, sourceId: string) {
  const rows = await db
    .select({
      lineNo: retailReturnLine.sourceLineNo,
      qty: sql<string>`trim_scale(sum(${retailReturnLine.quantity}::numeric))::text`,
    })
    .from(retailReturnLine)
    .innerJoin(retailReturn, eq(retailReturn.id, retailReturnLine.returnId))
    .where(eq(retailReturn.sourceId, sourceId))
    .groupBy(retailReturnLine.sourceLineNo);
  return new Map(rows.map((r) => [r.lineNo, scaledOrNil(r.qty)]));
}

export async function insertReturn(
  tx: NodePgDatabase,
  header: Omit<
    typeof retailReturn.$inferInsert,
    'subtotalMinor' | 'taxMinor' | 'totalMinor'
  >,
  lines: Array<{
    sourceLineNo: number;
    itemId: string;
    lotId?: string | null;
    quantity: string;
    share: Share;
  }>,
) {
  const totals = totalsOf(lines.map((l) => l.share));
  const [row] = await tx
    .insert(retailReturn)
    .values({
      ...header,
      subtotalMinor: totals.subtotal,
      taxMinor: totals.tax,
      totalMinor: totals.total,
    })
    .returning();
  await tx.insert(retailReturnLine).values(
    lines.map((l, i) => ({
      returnId: row.id,
      lineNo: i + 1,
      sourceLineNo: l.sourceLineNo,
      itemId: l.itemId,
      lotId: l.lotId,
      quantity: l.quantity,
      netMinor: l.share.net,
      taxMinor: l.share.tax,
    })),
  );
  return { ...returnToApi(row), replayed: false };
}
