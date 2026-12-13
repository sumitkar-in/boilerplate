import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Level } from './domain/valuation';
import { ivStockLevel } from './entities/stock';

type Spot = { itemId: string; warehouseId: string };

export const levelKey = (s: Spot) => `${s.itemId}:${s.warehouseId}`;

/**
 * Locks the levels of every item and warehouse named, always in the same order so two documents cannot
 * deadlock. A level that does not exist yet is created empty, so there is something to lock.
 */
export async function lockLevels(
  tx: NodePgDatabase,
  spots: Spot[],
  currency: string,
): Promise<Map<string, Level>> {
  const wanted = new Map(spots.map((s) => [levelKey(s), s]));
  const levels = new Map<string, Level>();
  for (const key of [...wanted.keys()].sort()) {
    const { itemId, warehouseId } = wanted.get(key)!;
    await tx
      .insert(ivStockLevel)
      .values({ itemId, warehouseId, qtyOnHand: 0n, valueMinor: 0n, currency })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(ivStockLevel)
      .where(
        and(
          eq(ivStockLevel.itemId, itemId),
          eq(ivStockLevel.warehouseId, warehouseId),
        ),
      )
      .for('update');
    levels.set(key, { qty: row.qtyOnHand, value: row.valueMinor });
  }
  return levels;
}
