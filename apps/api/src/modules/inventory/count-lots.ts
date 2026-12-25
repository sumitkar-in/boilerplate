import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  LotRuleError,
  assertSingleUnit,
  type ItemTracking,
} from './domain/lots';
import { formatQuantity, parseQuantity } from './domain/quantity';
import type { CountLotDto } from './dto/stock.dto';
import { ivCountLot } from './entities/count';
import { ivLot, ivLotLevel } from './entities/lot';
import type { StockItem } from './stock-access';
import { lockLotLevels, lotKey } from './stock-lots';

const held = (tx: NodePgDatabase, warehouseId: string, itemIds: string[]) =>
  tx
    .select({
      itemId: ivLotLevel.itemId,
      lotId: ivLotLevel.lotId,
      qty: ivLotLevel.qtyOnHand,
    })
    .from(ivLotLevel)
    .where(
      and(
        eq(ivLotLevel.warehouseId, warehouseId),
        inArray(ivLotLevel.itemId, itemIds),
        gt(ivLotLevel.qtyOnHand, 0n),
      ),
    );

/**
 * Lists on the sheet the lots the books show for the tracked items. Run again to refresh: what was already
 * counted stays for the lots still there.
 */
export async function snapshotLots(
  tx: NodePgDatabase,
  sheetId: string,
  warehouseId: string,
  itemIds: string[],
) {
  if (itemIds.length === 0) return;
  // Only these items' lots are taken again: the others keep what the books showed when they were listed.
  const mine = and(
    eq(ivCountLot.sheetId, sheetId),
    inArray(ivCountLot.itemId, itemIds),
  );
  const before = await tx.select().from(ivCountLot).where(mine);
  const counted = new Map(before.map((r) => [r.lotId, r.countedQty]));
  const now = await held(tx, warehouseId, itemIds);
  await tx.delete(ivCountLot).where(mine);
  if (now.length === 0) return;
  await tx.insert(ivCountLot).values(
    now.map((l) => ({
      sheetId,
      itemId: l.itemId,
      lotId: l.lotId,
      systemQty: l.qty,
      countedQty: counted.get(l.lotId) ?? null,
    })),
  );
}

/**
 * Records what was found of one tracked item and returns the line's total; `null` lots means the item was not
 * counted, which leaves its stock alone when posting.
 */
export async function countLots(
  tx: NodePgDatabase,
  sheetId: string,
  item: StockItem,
  found: CountLotDto[] | null,
): Promise<bigint | null> {
  const mine = and(
    eq(ivCountLot.sheetId, sheetId),
    eq(ivCountLot.itemId, item.id),
  );
  if (!found) {
    await tx.update(ivCountLot).set({ countedQty: null }).where(mine);
    return null;
  }
  const rows = await tx.select().from(ivCountLot).where(mine);
  const listed = new Set(rows.map((r) => r.lotId));
  const qty = new Map<string, bigint>();
  for (const f of found) {
    // Stock found where the books show none comes in by a transfer or a receipt, which say from where and at what cost.
    if (!listed.has(f.lotId))
      throw new ConflictException(
        `${item.name}: a unit is not on this sheet. Receive or transfer it here, then refresh`,
      );
    if (qty.has(f.lotId))
      throw new BadRequestException(`${item.name}: a unit appears twice`);
    let n: bigint;
    try {
      n = parseQuantity(f.countedQty, item.scale);
      if (n !== 0n)
        assertSingleUnit(item.tracking as ItemTracking, n, item.scale);
    } catch (e) {
      const message = (e as Error).message;
      if (e instanceof LotRuleError)
        throw new BadRequestException(`${item.name}: ${message}`);
      throw new BadRequestException(message);
    }
    qty.set(f.lotId, n);
  }
  for (const r of rows)
    await tx
      .update(ivCountLot)
      .set({ countedQty: qty.get(r.lotId) ?? 0n })
      .where(
        and(eq(ivCountLot.sheetId, sheetId), eq(ivCountLot.lotId, r.lotId)),
      );
  return [...qty.values()].reduce((s, n) => s + n, 0n);
}

/** The adjustment lines of the counted tracked items, refused when any of their lots moved since the snapshot. */
export async function lotVariances(
  tx: NodePgDatabase,
  sheetId: string,
  warehouseId: string,
  items: StockItem[],
  currency: string,
) {
  if (items.length === 0) return [];
  const ids = items.map((i) => i.id);
  const rows = await tx
    .select()
    .from(ivCountLot)
    .where(
      and(eq(ivCountLot.sheetId, sheetId), inArray(ivCountLot.itemId, ids)),
    );
  const levels = await lockLotLevels(
    tx,
    rows.map((r) => ({ lotId: r.lotId, itemId: r.itemId, warehouseId })),
    currency,
  );
  const now = await held(tx, warehouseId, ids);
  const listed = new Set(rows.map((r) => r.lotId));
  const moved = (itemId: string) =>
    new ConflictException(
      `Stock of ${items.find((i) => i.id === itemId)!.name} moved since counting: refresh the sheet`,
    );
  for (const n of now) if (!listed.has(n.lotId)) throw moved(n.itemId);
  for (const r of rows)
    if (
      levels.get(lotKey({ lotId: r.lotId, warehouseId }))!.qty !== r.systemQty
    )
      throw moved(r.itemId);
  return rows
    .filter((r) => r.countedQty !== null && r.countedQty !== r.systemQty)
    .map((r) => ({
      itemId: r.itemId,
      warehouseId,
      lotId: r.lotId,
      quantity: formatQuantity(
        r.countedQty! - r.systemQty,
        items.find((i) => i.id === r.itemId)!.scale,
      ),
    }));
}

/** The lots of a sheet with their numbers. */
export async function sheetLots(db: NodePgDatabase, sheetId: string) {
  return db
    .select({
      itemId: ivCountLot.itemId,
      lotId: ivCountLot.lotId,
      lotNo: ivLot.lotNo,
      imei2: ivLot.imei2,
      system: ivCountLot.systemQty,
      counted: ivCountLot.countedQty,
    })
    .from(ivCountLot)
    .innerJoin(ivLot, eq(ivLot.id, ivCountLot.lotId))
    .where(eq(ivCountLot.sheetId, sheetId))
    .orderBy(asc(ivLot.lotNo));
}
