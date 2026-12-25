import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  LotRuleError,
  assertSingleUnit,
  type ItemTracking,
} from './domain/lots';
import { formatQuantity, parseQuantity } from './domain/quantity';
import {
  TransferRuleError,
  receiptSplit,
  type ReceiptSplit,
} from './domain/transfer';
import { outValue, type Level, type Rounding } from './domain/valuation';
import type { GrnTransferLotDto, TransferLotDto } from './dto/transfer.dto';
import { ivLot } from './entities/lot';
import { ivTransferLot } from './entities/transfer';
import type { StockItem } from './stock-access';
import { lotKey } from './stock-lots';

/** One movement of a lot between two warehouses. */
export type LotMove = {
  itemId: string;
  warehouseId: string;
  lotId: string;
  qtyDelta: bigint;
  valueDeltaMinor: bigint;
};

const amount = (text: string, item: StockItem) => {
  try {
    return parseQuantity(text, item.scale);
  } catch (e) {
    throw new BadRequestException(`${item.name}: ${(e as Error).message}`);
  }
};

const oneUnit = (item: StockItem, qty: bigint) => {
  try {
    assertSingleUnit(item.tracking as ItemTracking, qty, item.scale);
  } catch (e) {
    if (e instanceof LotRuleError)
      throw new BadRequestException(`${item.name}: ${e.message}`);
    throw e;
  }
};

/** The lots a dispatch line names: each once, of this item, adding up to the line. */
export async function lotsToSend(
  tx: NodePgDatabase,
  item: StockItem,
  quantity: bigint,
  lots: TransferLotDto[] | undefined,
): Promise<Array<{ lotId: string; qty: bigint }>> {
  if (!lots?.length)
    throw new BadRequestException(
      `${item.name}: choose the units or batches to send`,
    );
  const ids = lots.map((l) => l.lotId);
  if (new Set(ids).size !== ids.length)
    throw new BadRequestException(`${item.name}: a unit appears twice`);
  const found = await tx
    .select({ id: ivLot.id })
    .from(ivLot)
    .where(and(inArray(ivLot.id, ids), eq(ivLot.itemId, item.id)));
  if (found.length !== ids.length)
    throw new BadRequestException(`${item.name}: that lot does not exist`);
  const out = lots.map((l) => {
    const qty = amount(l.quantity, item);
    if (qty <= 0n)
      throw new BadRequestException(`${item.name}: give a quantity above zero`);
    oneUnit(item, qty);
    return { lotId: l.lotId, qty };
  });
  if (out.reduce((s, l) => s + l.qty, 0n) !== quantity)
    throw new BadRequestException(
      `${item.name}: the units must add up to the quantity sent`,
    );
  return out;
}

/** Moves each lot from the source into transit at that lot's own cost. */
export function dispatchLots(
  item: StockItem,
  lots: Array<{ lotId: string; qty: bigint }>,
  levels: Map<string, Level>,
  from: string,
  transit: string,
  rounding: Rounding,
) {
  return lots.map(({ lotId, qty }) => {
    const level = levels.get(lotKey({ lotId, warehouseId: from }))!;
    if (level.qty < qty)
      throw new ConflictException(
        `Not enough stock of ${item.name} in that lot`,
      );
    const value = outValue(level, qty, rounding);
    const moves: LotMove[] = [
      {
        itemId: item.id,
        warehouseId: from,
        lotId,
        qtyDelta: -qty,
        valueDeltaMinor: -value,
      },
      {
        itemId: item.id,
        warehouseId: transit,
        lotId,
        qtyDelta: qty,
        valueDeltaMinor: value,
      },
    ];
    return { lotId, qty, value, moves };
  });
}

/**
 * Takes a receipt off the lots still in transit: the split of each, the moves, and the updated rows. Lots not
 * named stay in transit.
 */
export async function receiveLots(
  tx: NodePgDatabase,
  transferId: string,
  item: StockItem,
  lots: GrnTransferLotDto[] | undefined,
  rounding: Rounding,
  transit: string,
  to: string,
) {
  if (!lots?.length)
    throw new BadRequestException(
      `${item.name}: say which units or batches arrived`,
    );
  if (new Set(lots.map((l) => l.lotId)).size !== lots.length)
    throw new BadRequestException(`${item.name}: a unit appears twice`);
  const rows = await tx
    .select()
    .from(ivTransferLot)
    .where(
      and(
        eq(ivTransferLot.transferId, transferId),
        eq(ivTransferLot.itemId, item.id),
      ),
    )
    .for('update');
  const byLot = new Map(rows.map((r) => [r.lotId, r]));
  const total = { received: 0n, short: 0n, releasedMinor: 0n };
  const value = { receivedMinor: 0n, shortMinor: 0n };
  const moves: LotMove[] = [];
  for (const l of lots) {
    const row = byLot.get(l.lotId);
    if (!row)
      throw new BadRequestException(
        `${item.name}: a unit is not part of this transfer`,
      );
    const received = amount(l.receivedQty, item);
    const short = amount(l.shortQty ?? '0', item);
    let split: ReceiptSplit;
    try {
      split = receiptSplit(row, received, short, rounding);
    } catch (e) {
      if (e instanceof TransferRuleError)
        throw new BadRequestException(`${item.name}: ${e.message}`);
      throw e;
    }
    for (const part of [received, short]) if (part > 0n) oneUnit(item, part);
    moves.push({
      itemId: item.id,
      warehouseId: transit,
      lotId: l.lotId,
      qtyDelta: -(received + short),
      valueDeltaMinor: -split.releasedMinor,
    });
    if (received > 0n)
      moves.push({
        itemId: item.id,
        warehouseId: to,
        lotId: l.lotId,
        qtyDelta: received,
        valueDeltaMinor: split.receivedMinor,
      });
    total.received += received;
    total.short += short;
    total.releasedMinor += split.releasedMinor;
    value.receivedMinor += split.receivedMinor;
    value.shortMinor += split.shortMinor;
    await tx
      .update(ivTransferLot)
      .set({
        qtyReceived: row.qtyReceived + received,
        qtyShort: row.qtyShort + short,
        valueReleasedMinor: row.valueReleasedMinor + split.releasedMinor,
      })
      .where(
        and(
          eq(ivTransferLot.transferId, transferId),
          eq(ivTransferLot.lotId, l.lotId),
        ),
      );
  }
  return { ...total, ...value, moves };
}

/** The lots of a transfer with their numbers, for the screen and the printed notes. */
export async function transferLots(db: NodePgDatabase, transferId: string) {
  return db
    .select({
      itemId: ivTransferLot.itemId,
      lotId: ivTransferLot.lotId,
      lotNo: ivLot.lotNo,
      imei2: ivLot.imei2,
      sent: ivTransferLot.qtySent,
      received: ivTransferLot.qtyReceived,
      short: ivTransferLot.qtyShort,
    })
    .from(ivTransferLot)
    .innerJoin(ivLot, eq(ivLot.id, ivTransferLot.lotId))
    .where(eq(ivTransferLot.transferId, transferId))
    .orderBy(asc(ivLot.lotNo));
}

export const lotView = (
  l: Awaited<ReturnType<typeof transferLots>>[number],
  scale: number,
) => ({
  lotId: l.lotId,
  lotNo: l.lotNo,
  imei2: l.imei2,
  sentQty: formatQuantity(l.sent, scale),
  receivedQty: formatQuantity(l.received, scale),
  shortQty: formatQuantity(l.short, scale),
  inTransitQty: formatQuantity(l.sent - l.received - l.short, scale),
});
