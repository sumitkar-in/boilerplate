import { and, asc, eq, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ivItem } from './entities/item';
import { ivStockLevel } from './entities/stock';
import { ivUom } from './entities/uom';

/** Items at or below their reorder level, counting the stock the filter lets through. */
export async function lowStock(db: NodePgDatabase, levels: SQL | undefined) {
  const items = await db
    .select({
      itemId: ivItem.id,
      sku: ivItem.sku,
      item: ivItem.name,
      reorderLevel: ivItem.reorderLevel,
      reorderQty: ivItem.reorderQty,
      scale: ivUom.qtyScale,
      unit: ivUom.code,
    })
    .from(ivItem)
    .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
    .where(
      and(
        eq(ivItem.isActive, true),
        eq(ivItem.isStocked, true),
        sql`${ivItem.reorderLevel} IS NOT NULL`,
      ),
    )
    .orderBy(asc(ivItem.name));
  const stocks = await db
    .select({
      itemId: ivStockLevel.itemId,
      qty: sql<string>`coalesce(sum(${ivStockLevel.qtyOnHand}), 0)::text`,
    })
    .from(ivStockLevel)
    .where(levels)
    .groupBy(ivStockLevel.itemId);
  const stockMap = new Map(stocks.map((s) => [s.itemId, BigInt(s.qty)]));
  return items
    .map((it) => ({
      ...it,
      onHand: stockMap.get(it.itemId) ?? 0n,
      level: BigInt(it.reorderLevel ?? '0'),
    }))
    .filter((it) => it.onHand <= it.level);
}
