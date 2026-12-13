import { BadRequestException, ConflictException } from '@nestjs/common';
import { eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { BranchScope } from '../../core/org';
import { ivItem } from './entities/item';
import { ivUom } from './entities/uom';
import { ivWarehouse } from './entities/warehouse';

export type StockItem = {
  id: string;
  name: string;
  scale: number;
  tracking: string;
  hasExpiry: boolean;
};

/** Items that can hold stock, with their unit's decimal places. Any other id is refused. */
export async function stockItems(
  db: NodePgDatabase,
  ids: string[],
): Promise<Map<string, StockItem>> {
  const rows = await db
    .select({
      id: ivItem.id,
      name: ivItem.name,
      scale: ivUom.qtyScale,
      tracking: ivItem.tracking,
      hasExpiry: ivItem.hasExpiry,
      isStocked: ivItem.isStocked,
      isActive: ivItem.isActive,
    })
    .from(ivItem)
    .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
    .where(inArray(ivItem.id, ids));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const id of ids) {
    const item = byId.get(id);
    if (!item) throw new BadRequestException('An item does not exist');
    if (!item.isStocked)
      throw new BadRequestException(`${item.name} is not held in stock`);
  }
  return byId;
}

/** The one branch of the chosen warehouses. A document never spans branches: a transfer does that. */
export async function branchOfWarehouses(
  db: NodePgDatabase,
  ids: string[],
): Promise<string> {
  const rows = await db
    .select()
    .from(ivWarehouse)
    .where(inArray(ivWarehouse.id, ids));
  if (
    rows.length !== new Set(ids).size ||
    rows.some((w) => !w.isActive || w.isTransit)
  )
    throw new BadRequestException('Choose an active warehouse');
  const branchIds = [...new Set(rows.map((w) => w.branchId!))];
  if (branchIds.length > 1)
    throw new BadRequestException(
      'The warehouses belong to different branches: use a transfer',
    );
  return branchIds[0];
}

/** Restricts a query to warehouses of the user's branches (ADR 0092). */
export function warehouseInScope(column: unknown, scope: BranchScope): SQL[] {
  if (scope === null) return [];
  return [
    sql`${column} IN (SELECT id FROM iv_warehouses WHERE ${inArray(ivWarehouse.branchId, [...scope])})`,
  ];
}

/** Transfers and count sheets move stock with no lot, so they refuse an item that is followed by lot. */
export function assertUntracked(items: Iterable<StockItem>, what: string) {
  for (const item of items)
    if (item.tracking !== 'none')
      throw new ConflictException(
        `${item.name} is tracked by ${item.tracking}: ${what} is not available for it yet`,
      );
}
