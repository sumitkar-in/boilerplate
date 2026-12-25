import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { AuditLogService } from '../../core/common/audit-log.service';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, type RoundingMode } from '../../core/money';
import {
  BranchAccessService,
  BranchesService,
  LegalEntitiesService,
} from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateTransferDto, ReceiveTransferDto } from './dto/transfer.dto';
import {
  formatQuantity,
  parseQuantity,
  QuantityError,
} from './domain/quantity';
import {
  dispatchJournal,
  receiptJournal,
  receiptSplit,
  transferStatus,
  type ReceiptSplit,
  TransferRuleError,
} from './domain/transfer';
import { outValue } from './domain/valuation';
import { ivItem } from './entities/item';
import { ivDocument } from './entities/stock';
import {
  ivTransfer,
  ivTransferEvent,
  ivTransferLine,
  ivTransferLot,
} from './entities/transfer';
import { ivUom } from './entities/uom';
import { ivWarehouse } from './entities/warehouse';
import { stockItems } from './stock-access';
import { lockLotLevels } from './stock-lots';
import {
  dispatchLots,
  lotView,
  lotsToSend,
  receiveLots,
  transferLots,
} from './transfer-lots';
import { levelKey, lockLevels } from './stock-levels';
import { StockService, type Move } from './stock.service';

const hashOf = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

const TRANSIT_CODE = 'IN-TRANSIT';

/** The qty text to a scaled integer, as a 400 when it is not a valid quantity for the unit. */
function qty(text: string, scale: number, name: string): bigint {
  try {
    return parseQuantity(text, scale);
  } catch (e) {
    if (e instanceof QuantityError)
      throw new BadRequestException(`${name}: ${e.message}`);
    throw e;
  }
}

/**
 * Transfers between warehouses: dispatch moves stock into the in-transit warehouse at the source's average
 * cost, and each goods received note (GRN) moves it on to the destination. A shortage is written off at that
 * same cost. Posted stock documents never change; the transfer row only tracks how much is still on the way.
 */
@Injectable()
export class TransfersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly stock: StockService,
    private readonly access: BranchAccessService,
    private readonly branches: BranchesService,
    private readonly companies: LegalEntitiesService,
    private readonly audit: AuditLogService,
  ) {}

  async list(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const mine =
      scope === null
        ? []
        : [
            or(
              inArray(ivTransfer.fromBranchId, [...scope]),
              inArray(ivTransfer.toBranchId, [...scope]),
            ),
          ];
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        ivTransfer,
        query,
        {
          fields: {
            number: ivTransfer.number,
            status: ivTransfer.status,
            dispatchDate: ivTransfer.dispatchDate,
            createdAt: ivTransfer.createdAt,
          },
          searchFields: ['number'],
          defaultSort: { field: 'createdAt', direction: 'desc' },
        },
        mine.filter((c) => c !== undefined),
      ),
    );
  }

  async get(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [t] = await db
        .select()
        .from(ivTransfer)
        .where(eq(ivTransfer.id, id));
      const visible =
        t &&
        (scope === null ||
          scope.includes(t.fromBranchId) ||
          scope.includes(t.toBranchId));
      assertFound(visible ? t : undefined, 'Transfer');
      const lines = await db
        .select({
          itemId: ivTransferLine.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          unit: ivUom.code,
          scale: ivUom.qtyScale,
          sent: ivTransferLine.qtySent,
          received: ivTransferLine.qtyReceived,
          short: ivTransferLine.qtyShort,
        })
        .from(ivTransferLine)
        .innerJoin(ivItem, eq(ivItem.id, ivTransferLine.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .where(eq(ivTransferLine.transferId, id))
        .orderBy(asc(ivItem.name));
      const lots = await transferLots(db, id);
      const events = await db
        .select({
          status: ivTransferEvent.status,
          documentId: ivTransferEvent.documentId,
          number: ivDocument.number,
          reason: ivTransferEvent.reason,
          at: ivTransferEvent.at,
        })
        .from(ivTransferEvent)
        .innerJoin(ivDocument, eq(ivDocument.id, ivTransferEvent.documentId))
        .where(eq(ivTransferEvent.transferId, id))
        .orderBy(asc(ivTransferEvent.at));
      return {
        ...t,
        lines: lines.map(({ scale, sent, received, short, ...l }) => ({
          ...l,
          sentQty: formatQuantity(sent, scale),
          receivedQty: formatQuantity(received, scale),
          shortQty: formatQuantity(short, scale),
          inTransitQty: formatQuantity(sent - received - short, scale),
          lots: lots
            .filter((x) => x.itemId === l.itemId)
            .map((x) => lotView(x, scale)),
        })),
        events,
      };
    });
  }

  /** Creates the transfer and dispatches it in one step: there are no drafts. */
  async dispatch(tenant: TenantContext, dto: CreateTransferDto) {
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.dispatchWithin(tenant, tx, dto)),
    );
    await this.log(tenant, 'inventory.transfer.dispatch', result);
    return this.get(tenant, result.id);
  }

  async receive(tenant: TenantContext, id: string, dto: ReceiveTransferDto) {
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.receiveWithin(tenant, tx, id, dto)),
    );
    await this.log(tenant, 'inventory.transfer.receive', result);
    return this.get(tenant, id);
  }

  private async log(
    tenant: TenantContext,
    action: string,
    r: {
      id: string;
      documentId: string;
      voucherId: string | null;
      replayed: boolean;
    },
  ) {
    if (r.replayed) return;
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action,
      metadata: {
        transferId: r.id,
        documentId: r.documentId,
        voucherId: r.voucherId,
      },
    });
  }

  private async dispatchWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    dto: CreateTransferDto,
  ) {
    const hash = hashOf({ transfer: { ...dto, idempotencyKey: undefined } });
    const replay = await this.stock.replayOf(tx, dto.idempotencyKey, hash);
    if (replay) {
      const [t] = await tx
        .select()
        .from(ivTransfer)
        .where(eq(ivTransfer.dispatchDocumentId, replay.id));
      return {
        id: t.id,
        documentId: replay.id,
        voucherId: replay.voucherId,
        replayed: true,
      };
    }
    const ends = await this.warehouses(tx, [
      dto.fromWarehouseId,
      dto.toWarehouseId,
    ]);
    const from = ends.get(dto.fromWarehouseId)!;
    const to = ends.get(dto.toWarehouseId)!;
    if (from.id === to.id)
      throw new BadRequestException('Choose two different warehouses');
    await this.access.assertCanPost(tenant, from.branchId);
    await this.assertSameRegistration(tx, from.branchId!, to.branchId!);

    const ids = dto.lines.map((l) => l.itemId);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('An item appears twice: combine its lines');
    const items = await stockItems(tx, ids);
    const chosen = new Map<string, Array<{ lotId: string; qty: bigint }>>();
    for (const l of dto.lines) {
      const item = items.get(l.itemId)!;
      if (item.tracking === 'none') {
        if (l.lots?.length)
          throw new BadRequestException(`${item.name} is not tracked by lot`);
        continue;
      }
      const sent = qty(l.quantity, item.scale, item.name);
      chosen.set(l.itemId, await lotsToSend(tx, item, sent, l.lots));
    }
    const settings = await this.stock.settings(tx);
    const transitId = await this.transitWarehouse(tx);
    const levels = await lockLevels(
      tx,
      dto.lines.flatMap((l) => [
        { itemId: l.itemId, warehouseId: from.id },
        { itemId: l.itemId, warehouseId: transitId },
      ]),
      settings.currency,
    );
    // Lot levels after item levels, the order every posting takes them in.
    const lotLevels = await lockLotLevels(
      tx,
      [...chosen].flatMap(([itemId, lots]) =>
        lots.flatMap(({ lotId }) => [
          { lotId, itemId, warehouseId: from.id },
          { lotId, itemId, warehouseId: transitId },
        ]),
      ),
      settings.currency,
    );
    const rounding = {
      currency: currency(settings.currency),
      mode: settings.roundingMode as RoundingMode,
    };
    const moves: Move[] = [];
    const sentLots: Array<{
      itemId: string;
      lotId: string;
      qty: bigint;
      value: bigint;
    }> = [];
    const lines = dto.lines.map((l) => {
      const item = items.get(l.itemId)!;
      const sent = qty(l.quantity, item.scale, item.name);
      if (sent <= 0n)
        throw new BadRequestException(
          `${item.name}: give a quantity above zero`,
        );
      const level = levels.get(
        levelKey({ itemId: l.itemId, warehouseId: from.id }),
      )!;
      if (level.qty < sent && !settings.allowNegative)
        throw new ConflictException(`Not enough stock of ${item.name}`);
      const lots = chosen.get(l.itemId);
      if (lots) {
        const out = dispatchLots(
          item,
          lots,
          lotLevels,
          from.id,
          transitId,
          rounding,
        );
        moves.push(...out.flatMap((o) => o.moves));
        sentLots.push(...out.map((o) => ({ ...o, itemId: l.itemId })));
        const value = out.reduce((s, o) => s + o.value, 0n);
        return { itemId: l.itemId, sent, value };
      }
      const value = outValue(level, sent, rounding);
      moves.push(
        {
          itemId: l.itemId,
          warehouseId: from.id,
          qtyDelta: -sent,
          valueDeltaMinor: -value,
        },
        {
          itemId: l.itemId,
          warehouseId: transitId,
          qtyDelta: sent,
          valueDeltaMinor: value,
        },
      );
      return { itemId: l.itemId, sent, value };
    });
    const total = lines.reduce((s, l) => s + l.value, 0n);
    const transferId = randomUUID();
    const doc = await this.stock.write(tenant, tx, {
      type: 'transfer_dispatch',
      branchId: from.branchId!,
      date: dto.dispatchDate,
      narration: dto.narration,
      currency: settings.currency,
      idempotencyKey: dto.idempotencyKey,
      hash,
      moves,
      journal: dispatchJournal(total),
      source: { type: 'inventory.transfer', id: transferId },
    });
    await tx.insert(ivTransfer).values({
      id: transferId,
      number: doc.number,
      fromWarehouseId: from.id,
      toWarehouseId: to.id,
      fromBranchId: from.branchId!,
      toBranchId: to.branchId!,
      narration: dto.narration,
      dispatchDocumentId: doc.id,
      dispatchDate: dto.dispatchDate,
      createdBy: tenant.userId,
    });
    await tx.insert(ivTransferLine).values(
      lines.map((l) => ({
        transferId,
        itemId: l.itemId,
        qtySent: l.sent,
        valueSentMinor: l.value,
      })),
    );
    if (sentLots.length > 0)
      await tx.insert(ivTransferLot).values(
        sentLots.map((l) => ({
          transferId,
          itemId: l.itemId,
          lotId: l.lotId,
          qtySent: l.qty,
          valueSentMinor: l.value,
        })),
      );
    await tx.insert(ivTransferEvent).values({
      transferId,
      status: 'dispatched',
      documentId: doc.id,
      actor: tenant.userId,
    });
    return {
      id: transferId,
      documentId: doc.id,
      voucherId: doc.voucherId,
      replayed: false,
    };
  }

  private async receiveWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    id: string,
    dto: ReceiveTransferDto,
  ) {
    const hash = hashOf({ receive: id, ...dto, idempotencyKey: undefined });
    const replay = await this.stock.replayOf(tx, dto.idempotencyKey, hash);
    if (replay)
      return {
        id,
        documentId: replay.id,
        voucherId: replay.voucherId,
        replayed: true,
      };
    const [t] = await tx
      .select()
      .from(ivTransfer)
      .where(eq(ivTransfer.id, id))
      .for('update');
    assertFound(t, 'Transfer');
    if (t.status === 'received')
      throw new ConflictException('This transfer is already fully received');
    await this.access.assertCanPost(tenant, t.toBranchId);
    const lines = await tx
      .select()
      .from(ivTransferLine)
      .where(eq(ivTransferLine.transferId, id))
      .for('update');
    const byItem = new Map(lines.map((l) => [l.itemId, l]));
    const ids = dto.lines.map((l) => l.itemId);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('An item appears twice: combine its lines');
    const items = await stockItems(tx, ids);
    const settings = await this.stock.settings(tx);
    const transitId = await this.transitWarehouse(tx);
    await lockLevels(
      tx,
      ids.flatMap((itemId) => [
        { itemId, warehouseId: transitId },
        { itemId, warehouseId: t.toWarehouseId },
      ]),
      settings.currency,
    );
    const rounding = {
      currency: currency(settings.currency),
      mode: settings.roundingMode as RoundingMode,
    };
    await lockLotLevels(
      tx,
      dto.lines.flatMap((l) =>
        (l.lots ?? []).flatMap(({ lotId }) => [
          { lotId, itemId: l.itemId, warehouseId: transitId },
          { lotId, itemId: l.itemId, warehouseId: t.toWarehouseId },
        ]),
      ),
      settings.currency,
    );
    const moves: Move[] = [];
    let receivedTotal = 0n;
    let shortTotal = 0n;
    for (const l of dto.lines) {
      const line = byItem.get(l.itemId);
      if (!line)
        throw new BadRequestException('An item is not part of this transfer');
      const item = items.get(l.itemId)!;
      const received = qty(l.receivedQty, item.scale, item.name);
      const short = qty(l.shortQty ?? '0', item.scale, item.name);
      let split: ReceiptSplit;
      let lotMoves: Move[] | undefined;
      if (item.tracking === 'none') {
        if (l.lots?.length)
          throw new BadRequestException(`${item.name} is not tracked by lot`);
        try {
          split = receiptSplit(line, received, short, rounding);
        } catch (e) {
          if (e instanceof TransferRuleError)
            throw new BadRequestException(`${item.name}: ${e.message}`);
          throw e;
        }
      } else {
        const got = await receiveLots(
          tx,
          id,
          item,
          l.lots,
          rounding,
          transitId,
          t.toWarehouseId,
        );
        if (got.received !== received || got.short !== short)
          throw new BadRequestException(
            `${item.name}: the units must add up to the line`,
          );
        split = got;
        lotMoves = got.moves;
      }
      if (short > 0n && !dto.reason?.trim())
        throw new BadRequestException('Give the reason goods are short');
      if (lotMoves) moves.push(...lotMoves);
      else {
        moves.push({
          itemId: l.itemId,
          warehouseId: transitId,
          qtyDelta: -(received + short),
          valueDeltaMinor: -split.releasedMinor,
        });
        if (received > 0n)
          moves.push({
            itemId: l.itemId,
            warehouseId: t.toWarehouseId,
            qtyDelta: received,
            valueDeltaMinor: split.receivedMinor,
          });
      }
      receivedTotal += split.receivedMinor;
      shortTotal += split.shortMinor;
      Object.assign(line, {
        qtyReceived: line.qtyReceived + received,
        qtyShort: line.qtyShort + short,
        valueReleasedMinor: line.valueReleasedMinor + split.releasedMinor,
      });
      await tx
        .update(ivTransferLine)
        .set({
          qtyReceived: line.qtyReceived,
          qtyShort: line.qtyShort,
          valueReleasedMinor: line.valueReleasedMinor,
        })
        .where(
          and(
            eq(ivTransferLine.transferId, id),
            eq(ivTransferLine.itemId, l.itemId),
          ),
        );
    }
    const doc = await this.stock.write(tenant, tx, {
      type: 'transfer_receipt',
      branchId: t.toBranchId,
      date: dto.receiptDate,
      narration: dto.reason ?? `GRN for ${t.number}`,
      currency: settings.currency,
      idempotencyKey: dto.idempotencyKey,
      hash,
      moves,
      journal: receiptJournal(receivedTotal, shortTotal),
      source: { type: 'inventory.transfer', id },
    });
    const status = transferStatus(lines);
    await tx
      .update(ivTransfer)
      .set({ status, updatedAt: sql`now()` })
      .where(eq(ivTransfer.id, id));
    await tx.insert(ivTransferEvent).values({
      transferId: id,
      status,
      documentId: doc.id,
      reason: dto.reason,
      actor: tenant.userId,
    });
    return {
      id,
      documentId: doc.id,
      voucherId: doc.voucherId,
      replayed: false,
    };
  }

  /** Both ends: active, real (not in transit) warehouses that belong to a branch. */
  private async warehouses(tx: NodePgDatabase, ids: string[]) {
    const rows = await tx
      .select()
      .from(ivWarehouse)
      .where(inArray(ivWarehouse.id, ids));
    if (
      rows.length !== new Set(ids).size ||
      rows.some((w) => !w.isActive || w.isTransit)
    )
      throw new BadRequestException('Choose active warehouses');
    return new Map(rows.map((w) => [w.id, w]));
  }

  /** Branches under different tax registrations would make the move a taxable supply: not built yet (T-178). */
  private async assertSameRegistration(
    tx: NodePgDatabase,
    fromBranch: string,
    toBranch: string,
  ) {
    if (fromBranch === toBranch) return;
    if (!(await this.companies.sameCompany(tx, [fromBranch, toBranch])))
      throw new ConflictException(
        'These warehouses belong to different companies: record it as a sale and a purchase',
      );
    const [a, b] = await Promise.all([
      this.branches.registrationRefOf(tx, fromBranch),
      this.branches.registrationRefOf(tx, toBranch),
    ]);
    if (a !== b)
      throw new ConflictException(
        'These branches have different tax registrations: a transfer between them needs a tax document, which is not available yet',
      );
  }

  /** The tenant's one in-transit warehouse, created the first time it is needed. */
  private async transitWarehouse(tx: NodePgDatabase): Promise<string> {
    await tx
      .insert(ivWarehouse)
      .values({
        code: TRANSIT_CODE,
        name: 'In transit',
        isTransit: true,
        warehouseType: 'transit',
      })
      .onConflictDoNothing();
    const [row] = await tx
      .select({ id: ivWarehouse.id })
      .from(ivWarehouse)
      .where(eq(ivWarehouse.isTransit, true));
    return row.id;
  }

  /** A transfer with the warehouse names, for printing the dispatch note and the goods received note. */
  async printData(tenant: TenantContext, id: string) {
    const t = await this.get(tenant, id);
    const names = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: ivWarehouse.id, name: ivWarehouse.name })
        .from(ivWarehouse)
        .where(inArray(ivWarehouse.id, [t.fromWarehouseId, t.toWarehouseId])),
    );
    const name = (wid: string) => names.find((n) => n.id === wid)?.name ?? '';
    return {
      // Both ends are of one company (ADR 0125), so the source names it.
      branchId: t.fromBranchId,
      ...t,
      fromWarehouse: name(t.fromWarehouseId),
      toWarehouse: name(t.toWarehouseId),
    };
  }
}
