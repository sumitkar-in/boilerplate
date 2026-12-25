import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  LotRuleError,
  assertLotDates,
  assertLotNumber,
  assertSecondImei,
  sanitizeLotAttributes,
  type ItemTracking,
} from './domain/lots';
import type { Level } from './domain/valuation';
import { ivLot, ivLotField, ivLotLevel } from './entities/lot';
import { assertImeiUnused, lotWithImei } from './imei';
import type { StockLineDto } from './dto/stock.dto';
import type { StockItem } from './stock-access';

/** A lot level is found by lot and warehouse. */
export const lotKey = (s: { lotId: string; warehouseId: string }) =>
  `${s.lotId}:${s.warehouseId}`;

const mapRule = <T>(run: () => T): T => {
  try {
    return run();
  } catch (e) {
    if (e instanceof LotRuleError) throw new BadRequestException(e.message);
    throw e;
  }
};

/**
 * The lot every line of a tracked item belongs to, by line index. A line names an existing lot (`lotId`) or, for
 * stock coming in, gives the lot's number and details (`lot`): the lot is made, or found and topped up. Lines of
 * untracked items must name no lot. Nothing here moves stock.
 */
export async function resolveLots(
  tx: NodePgDatabase,
  items: Map<string, StockItem>,
  lines: readonly StockLineDto[],
  incoming: (line: StockLineDto) => boolean,
): Promise<Map<number, string>> {
  const defs = await tx.select().from(ivLotField);
  const resolved = new Map<number, string>();
  for (const [i, line] of lines.entries()) {
    const item = items.get(line.itemId)!;
    const tracking = item.tracking as ItemTracking;
    if (tracking === 'none') {
      if (line.lotId || line.lot)
        throw new BadRequestException(`${item.name} is not tracked by lot`);
      continue;
    }
    if (!line.lotId === !line.lot)
      throw new BadRequestException(
        `${item.name}: name the lot (an existing one, or the number of a new one)`,
      );
    if (line.lotId) {
      const [lot] = await tx
        .select({ id: ivLot.id, itemId: ivLot.itemId })
        .from(ivLot)
        .where(eq(ivLot.id, line.lotId));
      if (!lot || lot.itemId !== line.itemId)
        throw new BadRequestException(`${item.name}: that lot does not exist`);
      resolved.set(i, lot.id);
      continue;
    }
    if (!incoming(line))
      throw new BadRequestException(
        `${item.name}: stock going out must name an existing lot`,
      );
    resolved.set(i, await findOrMakeLot(tx, item, tracking, line, defs));
  }
  return resolved;
}

async function findOrMakeLot(
  tx: NodePgDatabase,
  item: StockItem,
  tracking: ItemTracking,
  line: StockLineDto,
  defs: Array<{ code: string; kind: string; isActive: boolean }>,
): Promise<string> {
  const lot = line.lot!;
  const lotNo = mapRule(() => assertLotNumber(tracking, lot.lotNo));
  const imei2 = mapRule(() => assertSecondImei(tracking, lotNo, lot.imei2));
  if (tracking === 'imei') {
    // A known phone is found by either number, whichever was scanned this time.
    const known = await lotWithImei(tx, lotNo);
    if (known && known.lot.itemId !== item.id)
      throw new ConflictException(
        `IMEI ${lotNo} already belongs to ${known.item}`,
      );
    if (imei2) await assertImeiUnused(tx, imei2, known?.lot.id);
    if (known) {
      if (imei2 && known.lot.imei2 && known.lot.imei2 !== imei2)
        throw new ConflictException(
          `${item.name}: ${lotNo} has another second IMEI`,
        );
      if (imei2 && !known.lot.imei2 && known.lot.lotNo !== imei2)
        await tx.update(ivLot).set({ imei2 }).where(eq(ivLot.id, known.lot.id));
      return known.lot.id;
    }
  }
  mapRule(() => assertLotDates(item.hasExpiry, lot.expiryDate, lot.mfgDate));
  const attributes = mapRule(() =>
    sanitizeLotAttributes(
      defs.map((d) => ({
        code: d.code,
        kind: d.kind as 'text' | 'number' | 'date',
        isActive: d.isActive,
      })),
      lot.attributes,
    ),
  );
  const [found] = await tx
    .select()
    .from(ivLot)
    .where(
      and(
        eq(ivLot.itemId, item.id),
        sql`lower(${ivLot.lotNo}) = lower(${lotNo})`,
      ),
    )
    .for('update');
  if (found) {
    if (
      tracking === 'batch' &&
      (found.expiryDate ?? null) !== (lot.expiryDate ?? null)
    )
      throw new ConflictException(
        `${item.name}: batch ${lotNo} already has another expiry date`,
      );
    return found.id;
  }
  const [made] = await tx
    .insert(ivLot)
    .values({
      itemId: item.id,
      lotNo,
      imei2: imei2 ?? null,
      expiryDate: lot.expiryDate ?? null,
      mfgDate: lot.mfgDate ?? null,
      unitCostMinor:
        line.unitCostMinor === undefined ? null : BigInt(line.unitCostMinor),
      salePriceMinor:
        lot.salePriceMinor === undefined ? null : BigInt(lot.salePriceMinor),
      attributes,
    })
    .returning({ id: ivLot.id });
  return made.id;
}

/**
 * Locks the lot levels a document touches, after the item levels and always in the same order. A level that
 * does not exist yet is created empty, so there is something to lock.
 */
export async function lockLotLevels(
  tx: NodePgDatabase,
  spots: ReadonlyArray<{ lotId: string; warehouseId: string; itemId: string }>,
  currency: string,
): Promise<Map<string, Level>> {
  const wanted = new Map(spots.map((s) => [lotKey(s), s]));
  const levels = new Map<string, Level>();
  for (const key of [...wanted.keys()].sort()) {
    const { lotId, warehouseId, itemId } = wanted.get(key)!;
    await tx
      .insert(ivLotLevel)
      .values({
        lotId,
        warehouseId,
        itemId,
        qtyOnHand: 0n,
        valueMinor: 0n,
        currency,
      })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(ivLotLevel)
      .where(
        and(
          eq(ivLotLevel.lotId, lotId),
          eq(ivLotLevel.warehouseId, warehouseId),
        ),
      )
      .for('update');
    levels.set(key, { qty: row.qtyOnHand, value: row.valueMinor });
  }
  return levels;
}

/** A serial or IMEI number that is already in stock cannot come in again. */
export function assertSerialFree(
  item: StockItem,
  lotNo: string,
  lotQty: bigint,
) {
  if ((item.tracking === 'serial' || item.tracking === 'imei') && lotQty > 0n)
    throw new ConflictException(`${item.name}: ${lotNo} is already in stock`);
}

/**
 * How many of each lot are in stock anywhere, in transit included. The lots are locked, so a unit cannot be
 * brought in twice at once.
 */
export async function heldAnywhere(
  tx: NodePgDatabase,
  lotIds: readonly string[],
): Promise<Map<string, bigint>> {
  const ids = [...new Set(lotIds)].sort();
  if (ids.length === 0) return new Map();
  await tx
    .select({ id: ivLot.id })
    .from(ivLot)
    .where(inArray(ivLot.id, ids))
    .orderBy(asc(ivLot.id))
    .for('update');
  const rows = await tx
    .select({
      lotId: ivLotLevel.lotId,
      qty: sql<string>`sum(${ivLotLevel.qtyOnHand})`,
    })
    .from(ivLotLevel)
    .where(inArray(ivLotLevel.lotId, ids))
    .groupBy(ivLotLevel.lotId);
  return new Map(rows.map((r) => [r.lotId, BigInt(r.qty)]));
}
