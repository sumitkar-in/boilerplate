import { inChunks } from '../../core/common/query/chunks';
import { stockJournal, type JournalLine } from './domain/stock-journal';
import { StockJournalService } from './stock-journal.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, type RoundingMode } from '../../core/money';
import { NumberingService } from '../../core/numbering';
import { BranchAccessService, LegalEntitiesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { StockDocumentDto, StockLineDto } from './dto/stock.dto';
import {
  formatQuantity,
  parseQuantity,
  QuantityError,
} from './domain/quantity';
import {
  lineValue,
  outValue,
  type Level,
  type Rounding,
} from './domain/valuation';
import { ivCategory } from './entities/category';
import { ivItem } from './entities/item';
import { ivLot } from './entities/lot';
import {
  LotRuleError,
  assertSingleUnit,
  type ItemTracking,
} from './domain/lots';
import {
  assertSerialFree,
  lockLotLevels,
  lotKey,
  resolveLots,
  heldAnywhere,
} from './stock-lots';
import { ivUom } from './entities/uom';
import { ivSettings } from './entities/settings';
import { ivWarehouse } from './entities/warehouse';
import { ivDocument, ivStockLevel, ivStockMove } from './entities/stock';
import { branchOfWarehouses, stockItems, type StockItem } from './stock-access';
import { lockLevels, levelKey } from './stock-levels';

export type DocumentType =
  | 'opening'
  | 'receipt'
  | 'issue'
  | 'consumption'
  | 'adjustment'
  | 'sales_return'
  | 'purchase_return';
/** Every kind of stock document the ledger holds; transfers write theirs through `write`. */
export type LedgerDocType =
  DocumentType | 'transfer_dispatch' | 'transfer_receipt';

export type Move = {
  itemId: string;
  warehouseId: string;
  /** The lot of a tracked item's move. */
  lotId?: string | null;
  qtyDelta: bigint;
  valueDeltaMinor: bigint;
};

const hashOf = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** The signed move of one line at the current level. Only stock coming in carries its own cost. */
function moveOf(
  type: DocumentType,
  line: StockLineDto,
  item: StockItem,
  level: Level,
  rounding: Rounding,
): Move {
  let qty: bigint;
  try {
    qty = parseQuantity(line.quantity, item.scale);
  } catch (e) {
    if (e instanceof QuantityError)
      throw new BadRequestException(`${item.name}: ${e.message}`);
    throw e;
  }
  if (qty === 0n || (qty < 0n && type !== 'adjustment'))
    throw new BadRequestException(`${item.name}: give a quantity above zero`);
  const incoming =
    type === 'opening' ||
    type === 'receipt' ||
    type === 'sales_return' ||
    (type === 'adjustment' && qty > 0n);
  const cost = line.unitCostMinor;
  let value: bigint;
  if (incoming && cost !== undefined) {
    if (BigInt(cost) < 0n)
      throw new BadRequestException(`${item.name}: cost cannot be negative`);
    value = lineValue(qty, BigInt(cost), item.scale, rounding);
  } else if (incoming) {
    // A gain found on count or a sales return without explicit cost is valued at the average; with nothing on hand there is none.
    if ((type !== 'adjustment' && type !== 'sales_return') || level.qty <= 0n)
      throw new BadRequestException(`${item.name}: give the unit cost`);
    value = outValue({ qty: level.qty, value: level.value }, qty, rounding);
  } else {
    const out = qty < 0n ? -qty : qty;
    value = -outValue(level, out, rounding);
    qty = -out;
  }
  return {
    itemId: line.itemId,
    warehouseId: line.warehouseId,
    qtyDelta: qty,
    valueDeltaMinor: value,
  };
}

/**
 * The single writer of stock: every document and move goes through here, in one transaction, under a lock
 * on the levels it touches.
 */
@Injectable()
export class StockService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
    private readonly journal: StockJournalService,
    private readonly companies: LegalEntitiesService,
  ) {}

  async post(tenant: TenantContext, type: DocumentType, dto: StockDocumentDto) {
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.postWithin(tenant, tx, type, dto)),
    );
    await this.log(
      tenant,
      `inventory.${type}.post`,
      result.id,
      result.replayed,
      result.voucherId,
    );
    return result;
  }

  /** The warehouse marked as default (the oldest when several are), or null when there is none. */
  async defaultWarehouseId(tx: NodePgDatabase): Promise<string | null> {
    const [row] = await tx
      .select({ id: ivWarehouse.id })
      .from(ivWarehouse)
      .where(
        and(eq(ivWarehouse.isDefault, true), eq(ivWarehouse.isTransit, false)),
      )
      .orderBy(ivWarehouse.createdAt)
      .limit(1);
    return row?.id ?? null;
  }

  /** What is on hand per item and warehouse, as decimal quantities in the item's unit; nothing on hand reads "0". */
  async availableQuantities(
    tx: NodePgDatabase,
    spots: ReadonlyArray<{ itemId: string; warehouseId: string }>,
  ) {
    const found = new Map<string, string>();
    for (const s of spots) {
      const [row] = await tx
        .select({ qty: ivStockLevel.qtyOnHand, scale: ivUom.qtyScale })
        .from(ivItem)
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .leftJoin(
          ivStockLevel,
          and(
            eq(ivStockLevel.itemId, ivItem.id),
            eq(ivStockLevel.warehouseId, s.warehouseId),
          ),
        )
        .where(eq(ivItem.id, s.itemId));
      found.set(
        `${s.itemId}:${s.warehouseId}`,
        row ? formatQuantity(row.qty ?? 0n, row.scale) : '0',
      );
    }
    return found;
  }

  /** Every stocked item with what is on hand across the warehouses of the given branches. */
  async onHandTotals(tx: NodePgDatabase, scope: readonly string[] | null) {
    const items = await tx
      .select({
        itemId: ivItem.id,
        sku: ivItem.sku,
        name: ivItem.name,
        reorderLevel: ivItem.reorderLevel,
        scale: ivUom.qtyScale,
      })
      .from(ivItem)
      .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
      .where(eq(ivItem.isStocked, true));
    const levels = await tx
      .select({ itemId: ivStockLevel.itemId, qty: ivStockLevel.qtyOnHand })
      .from(ivStockLevel)
      .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivStockLevel.warehouseId))
      .where(
        scope === null ? undefined : inArray(ivWarehouse.branchId, [...scope]),
      );
    const totals = new Map<string, bigint>();
    for (const l of levels)
      totals.set(l.itemId, (totals.get(l.itemId) ?? 0n) + l.qty);
    return items.map((i) => ({
      itemId: i.itemId,
      sku: i.sku,
      name: i.name,
      onHand: formatQuantity(totals.get(i.itemId) ?? 0n, i.scale),
      reorderLevel:
        i.reorderLevel === null
          ? null
          : formatQuantity(BigInt(i.reorderLevel), i.scale),
    }));
  }

  /** Active items by their SKU, whatever its case, for orders that arrive naming them. */
  async idsBySku(tx: NodePgDatabase, skus: readonly string[]) {
    const wanted = [...new Set(skus.map((s) => s.toLowerCase()))];
    const rows = wanted.length
      ? await tx
          .select({ id: ivItem.id, sku: ivItem.sku })
          .from(ivItem)
          .where(
            and(
              inArray(sql`lower(${ivItem.sku})`, wanted),
              eq(ivItem.isActive, true),
            ),
          )
      : [];
    return new Map(rows.map((r) => [r.sku.toLowerCase(), r.id]));
  }

  /** Name, code and whether stock is kept, for the items a document of another module refers to. */
  async itemFacts(tx: NodePgDatabase, ids: readonly string[]) {
    const rows = ids.length
      ? await tx
          .select({
            id: ivItem.id,
            sku: ivItem.sku,
            name: ivItem.name,
            isStocked: ivItem.isStocked,
            tracking: ivItem.tracking,
            hsnCodeId: ivItem.hsnCodeId,
            unitCode: ivUom.code,
            salePriceMinor: ivItem.salePriceMinor,
            categoryId: ivItem.categoryId,
          })
          .from(ivItem)
          .leftJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
          .where(inArray(ivItem.id, [...ids]))
      : [];
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** The item, number and expiry of lots another module's document refers to. */
  async lotFacts(tx: NodePgDatabase, ids: readonly string[]) {
    const rows = ids.length
      ? await tx
          .select({
            id: ivLot.id,
            itemId: ivLot.itemId,
            lotNo: ivLot.lotNo,
            imei2: ivLot.imei2,
            expiryDate: ivLot.expiryDate,
          })
          .from(ivLot)
          .where(inArray(ivLot.id, [...ids]))
      : [];
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** The stock value a document took out, in minor units. */
  async issuedValue(tx: NodePgDatabase, documentId: string): Promise<bigint> {
    const moves = await tx
      .select({ value: ivStockMove.valueDeltaMinor })
      .from(ivStockMove)
      .where(eq(ivStockMove.documentId, documentId));
    return moves.reduce((s, m) => s - m.value, 0n);
  }

  /** The usual warehouse when it is the branch company's, else the branch's own default. */
  async warehouseFor(
    tx: NodePgDatabase,
    branchId: string | null | undefined,
    usual: string | null | undefined,
  ) {
    if (usual) {
      const held = await branchOfWarehouses(tx, [usual]);
      if (await this.companies.sameCompany(tx, [held, branchId])) return usual;
    }
    if (!branchId) return usual ?? undefined;
    const [own] = await tx
      .select({ id: ivWarehouse.id })
      .from(ivWarehouse)
      .where(
        and(
          eq(ivWarehouse.branchId, branchId),
          eq(ivWarehouse.isDefault, true),
          eq(ivWarehouse.isActive, true),
        ),
      );
    return own?.id ?? usual ?? undefined;
  }

  /** Goods move only on documents of the company that holds them. */
  async assertSameCompany(
    tx: NodePgDatabase,
    warehouseId: string,
    branchId: string | null | undefined,
  ) {
    const held = await branchOfWarehouses(tx, [warehouseId]);
    if (!(await this.companies.sameCompany(tx, [held, branchId])))
      throw new ConflictException(
        "The warehouse belongs to another company: choose one of this document's own",
      );
  }

  /** Cost of what each document moved, per item: positive for goods out, negative for goods back. */
  async costByItem(tx: NodePgDatabase, documentIds: readonly string[]) {
    const out = new Map<string, bigint>();
    for (const ids of inChunks(documentIds)) {
      const rows = await tx
        .select({
          documentId: ivStockMove.documentId,
          itemId: ivStockMove.itemId,
          value: sql<string>`sum(${ivStockMove.valueDeltaMinor})::text`,
        })
        .from(ivStockMove)
        .where(inArray(ivStockMove.documentId, ids))
        .groupBy(ivStockMove.documentId, ivStockMove.itemId);
      for (const r of rows)
        out.set(`${r.documentId}:${r.itemId}`, -BigInt(r.value));
    }
    return out;
  }

  /** Category names by id, for reports outside this module. */
  async categoryNames(tx: NodePgDatabase, ids: readonly string[]) {
    const rows = ids.length
      ? await tx
          .select({ id: ivCategory.id, name: ivCategory.name })
          .from(ivCategory)
          .where(inArray(ivCategory.id, [...ids]))
      : [];
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /**
   * What a stock issue of another module's document took out, per item and lot: the quantity and the cost of
   * one unit, so a return can bring the goods back at the value they left at.
   */
  async issuedOf(tx: NodePgDatabase, documentId: string) {
    const rows = await tx
      .select({
        itemId: ivStockMove.itemId,
        lotId: ivStockMove.lotId,
        qty: ivStockMove.qtyDelta,
        value: ivStockMove.valueDeltaMinor,
        scale: ivUom.qtyScale,
      })
      .from(ivStockMove)
      .innerJoin(ivItem, eq(ivItem.id, ivStockMove.itemId))
      .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
      .where(eq(ivStockMove.documentId, documentId));
    const out = new Map<
      string,
      { qty: bigint; value: bigint; scale: number }
    >();
    for (const r of rows) {
      const key = `${r.itemId}:${r.lotId ?? ''}`;
      const have = out.get(key) ?? { qty: 0n, value: 0n, scale: r.scale };
      have.qty -= r.qty;
      have.value -= r.value;
      out.set(key, have);
    }
    return new Map(
      [...out].map(([key, v]) => [
        key,
        {
          quantity: formatQuantity(v.qty, v.scale),
          unitCostMinor: (
            (v.value * 10n ** BigInt(v.scale) * 2n + v.qty) /
            (v.qty * 2n)
          ).toString(),
        },
      ]),
    );
  }

  /** For callers that must commit stock together with their own rows (a count sheet). */
  async postWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    type: DocumentType,
    dto: StockDocumentDto,
    source?: { type: string; id: string },
  ) {
    const hash = hashOf({ type, ...dto, idempotencyKey: undefined });
    const replay = await this.replayOf(tx, dto.idempotencyKey, hash);
    if (replay) return replay;
    const branchId = await branchOfWarehouses(
      tx,
      dto.lines.map((l) => l.warehouseId),
    );
    await this.access.assertCanPost(tenant, branchId);
    const settings = await this.settings(tx, dto.currency);
    const items = await stockItems(tx, [
      ...new Set(dto.lines.map((l) => l.itemId)),
    ]);
    const levels = await lockLevels(tx, dto.lines, settings.currency);
    const lotIds = await resolveLots(
      tx,
      items,
      dto.lines,
      (l) =>
        type === 'opening' ||
        type === 'receipt' ||
        type === 'sales_return' ||
        (type === 'adjustment' && !l.quantity.startsWith('-')),
    );
    const lotLevels = await lockLotLevels(
      tx,
      [...lotIds].map(([i, lotId]) => ({
        lotId,
        warehouseId: dto.lines[i].warehouseId,
        itemId: dto.lines[i].itemId,
      })),
      settings.currency,
    );
    if (type === 'opening') await this.assertNotOpened(tx, dto.lines, lotIds);
    const held = await heldAnywhere(tx, [...lotIds.values()]);
    const rounding = {
      currency: currency(settings.currency),
      mode: settings.roundingMode as RoundingMode,
    };
    const moves = dto.lines.map((line, i) => {
      const item = items.get(line.itemId)!;
      const level = levels.get(levelKey(line))!;
      const lotId = lotIds.get(i);
      const lotLevel = lotId
        ? lotLevels.get(lotKey({ lotId, warehouseId: line.warehouseId }))
        : undefined;
      // A tracked line is valued at its own lot, and the item level moves by the same value.
      const move = {
        ...moveOf(type, line, item, lotLevel ?? level, rounding),
        lotId: lotId ?? null,
      };
      if (lotLevel) {
        try {
          assertSingleUnit(
            item.tracking as ItemTracking,
            move.qtyDelta,
            item.scale,
          );
        } catch (e) {
          if (e instanceof LotRuleError)
            throw new BadRequestException(`${item.name}: ${e.message}`);
          throw e;
        }
        // One unit is in one place: the check is across every warehouse, not this one.
        const everywhere = held.get(lotId!) ?? 0n;
        if (move.qtyDelta > 0n)
          assertSerialFree(item, line.lot?.lotNo ?? 'that unit', everywhere);
        held.set(lotId!, everywhere + move.qtyDelta);
        lotLevel.qty += move.qtyDelta;
        lotLevel.value += move.valueDeltaMinor;
        if (lotLevel.qty < 0n)
          throw new ConflictException(
            `Not enough stock of ${item.name} in that lot`,
          );
      }
      level.qty += move.qtyDelta;
      level.value += move.valueDeltaMinor;
      if (level.qty < 0n && !settings.allowNegative)
        throw new ConflictException(`Not enough stock of ${item.name}`);
      return move;
    });
    return this.write(tenant, tx, {
      type,
      branchId,
      date: dto.documentDate,
      narration: dto.narration,
      currency: settings.currency,
      idempotencyKey: dto.idempotencyKey,
      hash,
      moves,
      source,
    });
  }

  /** Posts the opposite moves at exactly the original values. */
  async reverse(
    tenant: TenantContext,
    id: string,
    dto: { documentDate: string; idempotencyKey: string },
  ) {
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.reverseWithin(tenant, tx, id, dto)),
    );
    await this.log(
      tenant,
      'inventory.document.reverse',
      result.id,
      result.replayed,
      result.voucherId,
    );
    return result;
  }

  /** Undoing a sale must not put a serial or IMEI unit in stock a second time. */
  private async assertUnitsStayOne(
    tx: NodePgDatabase,
    moves: ReadonlyArray<{
      itemId: string;
      lotId: string | null;
      qtyDelta: bigint;
    }>,
  ) {
    const coming = moves.filter((m) => m.lotId && m.qtyDelta > 0n);
    if (coming.length === 0) return;
    const items = await stockItems(
      tx,
      coming.map((m) => m.itemId),
    );
    const held = await heldAnywhere(
      tx,
      coming.map((m) => m.lotId!),
    );
    for (const m of coming)
      assertSerialFree(
        items.get(m.itemId)!,
        'that unit',
        held.get(m.lotId!) ?? 0n,
      );
  }

  /** The reversal inside the caller's transaction, for a document that returns stock together with its own rows. */
  async reverseWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    id: string,
    dto: { documentDate: string; idempotencyKey: string },
  ) {
    const [original] = await tx
      .select()
      .from(ivDocument)
      .where(eq(ivDocument.id, id));
    assertFound(original, 'Stock document');
    const hash = hashOf({ reverses: id, date: dto.documentDate });
    const replay = await this.replayOf(tx, dto.idempotencyKey, hash);
    if (replay) return replay;
    if (original.reversalOfId)
      throw new ConflictException('A reversal cannot be reversed');
    if (original.type.startsWith('transfer_'))
      throw new ConflictException(
        'A transfer cannot be reversed: send the stock back with a return transfer',
      );
    const [done] = await tx
      .select({ id: ivDocument.id })
      .from(ivDocument)
      .where(eq(ivDocument.reversalOfId, id));
    if (done) throw new ConflictException('This document is already reversed');
    await this.access.assertCanPost(tenant, original.branchId);
    const lines = await tx
      .select()
      .from(ivStockMove)
      .where(eq(ivStockMove.documentId, id))
      .orderBy(ivStockMove.lineNo);
    const settings = await this.settings(tx, original.currency);
    const levels = await lockLevels(tx, lines, settings.currency);
    const lotLevels = await lockLotLevels(
      tx,
      lines
        .filter((l) => l.lotId)
        .map((l) => ({
          lotId: l.lotId!,
          warehouseId: l.warehouseId,
          itemId: l.itemId,
        })),
      settings.currency,
    );
    const moves = lines.map((l) => ({
      itemId: l.itemId,
      warehouseId: l.warehouseId,
      lotId: l.lotId,
      qtyDelta: -l.qtyDelta,
      valueDeltaMinor: -l.valueDeltaMinor,
    }));
    await this.assertUnitsStayOne(tx, moves);
    for (const move of moves) {
      const level = levels.get(levelKey(move))!;
      level.qty += move.qtyDelta;
      level.value += move.valueDeltaMinor;
      if (move.lotId) {
        const lotLevel = lotLevels.get(
          lotKey({ lotId: move.lotId, warehouseId: move.warehouseId }),
        )!;
        lotLevel.qty += move.qtyDelta;
        lotLevel.value += move.valueDeltaMinor;
      }
    }
    for (const l of [...levels.values(), ...lotLevels.values()]) {
      const short = l.qty < 0n && !settings.allowNegative;
      // Value must neither go negative nor stay behind with no stock.
      if (
        short ||
        (l.qty >= 0n && l.value < 0n) ||
        (l.qty === 0n && l.value !== 0n)
      )
        throw new ConflictException(
          'This stock has moved on since: post an adjustment instead',
        );
    }
    return this.write(tenant, tx, {
      type: original.type as DocumentType,
      branchId: original.branchId!,
      date: dto.documentDate,
      narration: `Reversal of ${original.number}`,
      currency: original.currency,
      idempotencyKey: dto.idempotencyKey,
      hash,
      moves,
      reversalOfId: id,
    });
  }

  private async log(
    tenant: TenantContext,
    action: string,
    documentId: string,
    replayed: boolean,
    voucherId: string | null,
  ) {
    if (replayed) return;
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action,
      metadata: { documentId, voucherId },
    });
  }

  async replayOf(tx: NodePgDatabase, key: string, hash: string) {
    // Two requests with one key queue here, so the second sees the first.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':iv-idem:' || ${key}))`,
    );
    const [row] = await tx
      .select()
      .from(ivDocument)
      .where(eq(ivDocument.idempotencyKey, key));
    if (!row) return null;
    if (row.requestHash !== hash)
      throw new ConflictException(
        'This idempotency key was already used for a different document',
      );
    return {
      id: row.id,
      number: row.number,
      replayed: true,
      voucherId: row.voucherId,
    };
  }

  /** The settings row; the first valued document fixes the stock currency. */
  async settings(tx: NodePgDatabase, given?: string) {
    const [row] = await tx.select().from(ivSettings).for('update');
    const code = row.currency ?? given;
    if (!code)
      throw new BadRequestException('Give the currency of the stock values');
    if (given && given !== code)
      throw new ConflictException(`Stock is valued in ${code}`);
    if (!row.currency) await tx.update(ivSettings).set({ currency: code });
    return { ...row, currency: code };
  }

  /** Opening stock is entered once per item and warehouse, and once per lot for a tracked item. */
  private async assertNotOpened(
    tx: NodePgDatabase,
    lines: StockLineDto[],
    lotIds: Map<number, string>,
  ) {
    const seen = new Set<string>();
    for (const [i, line] of lines.entries()) {
      const lotId = lotIds.get(i);
      const key = lotId ? `${levelKey(line)}:${lotId}` : levelKey(line);
      const found = await tx.execute(
        sql`SELECT 1 FROM iv_stock_moves m JOIN iv_documents d ON d.id = m.document_id
            WHERE m.item_id = ${line.itemId} AND m.warehouse_id = ${line.warehouseId}
              AND m.lot_id IS NOT DISTINCT FROM ${lotId ?? null}::uuid
              AND d.type = 'opening' AND d.reversal_of_id IS NULL
              AND NOT EXISTS (SELECT 1 FROM iv_documents r WHERE r.reversal_of_id = d.id)`,
      );
      if (seen.has(key) || found.rows.length > 0)
        throw new ConflictException(
          'Opening stock is already entered for an item',
        );
      seen.add(key);
    }
  }

  /** Writes one document and its moves, and its journal when Accounting is on. Callers hold the level locks. */
  async write(
    tenant: TenantContext,
    tx: NodePgDatabase,
    doc: {
      type: LedgerDocType;
      branchId: string;
      date: string;
      narration?: string;
      currency: string;
      idempotencyKey: string;
      hash: string;
      moves: Move[];
      reversalOfId?: string;
      /** The journal, when it is not the plain one for the type (a transfer). */
      journal?: JournalLine[];
      source?: { type: string; id: string };
    },
  ) {
    const [settings] = await tx.select().from(ivSettings);
    const { formatted } = await this.numbering.next(
      tx,
      `inventory.${doc.type}`,
      '',
      {
        prefix: settings.documentPrefixes[doc.type],
        padding: settings.codePadding,
      },
    );
    const id = randomUUID();
    const net = doc.moves.reduce((sum, m) => sum + m.valueDeltaMinor, 0n);
    const lines =
      doc.journal ??
      (doc.type === 'transfer_dispatch' || doc.type === 'transfer_receipt'
        ? []
        : stockJournal(doc.type, net));
    const voucherId = this.journal.linked(tenant)
      ? await this.journal.post(tenant, tx, {
          id,
          type: doc.type,
          number: formatted,
          date: doc.date,
          branchId: doc.branchId,
          currency: doc.currency,
          idempotencyKey: doc.idempotencyKey,
          lines,
        })
      : null;
    await tx.insert(ivDocument).values({
      id,
      voucherId,
      sourceType: doc.source?.type,
      sourceId: doc.source?.id,
      type: doc.type,
      number: formatted,
      documentDate: doc.date,
      branchId: doc.branchId,
      narration: doc.narration,
      currency: doc.currency,
      idempotencyKey: doc.idempotencyKey,
      requestHash: doc.hash,
      reversalOfId: doc.reversalOfId,
      createdBy: tenant.userId,
    });
    await tx.insert(ivStockMove).values(
      doc.moves.map((m, i) => ({
        ...m,
        documentId: id,
        lineNo: i + 1,
        currency: doc.currency,
        moveDate: doc.date,
      })),
    );
    return { id, number: formatted, replayed: false, voucherId };
  }
}
