import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CountLinesDto, CreateCountSheetDto } from './dto/stock.dto';
import { formatQuantity, parseQuantity } from './domain/quantity';
import { ivCountLine, ivCountSheet } from './entities/count';
import { countLots, lotVariances, sheetLots, snapshotLots } from './count-lots';
import { ivItem } from './entities/item';
import { ivSettings } from './entities/settings';
import { ivStockLevel } from './entities/stock';
import { ivUom } from './entities/uom';
import {
  branchOfWarehouses,
  stockItems,
  warehouseInScope,
} from './stock-access';
import { levelKey, lockLevels } from './stock-levels';
import { StockService } from './stock.service';

async function onHand(db: NodePgDatabase, warehouseId: string) {
  const rows = await db
    .select()
    .from(ivStockLevel)
    .where(
      and(
        eq(ivStockLevel.warehouseId, warehouseId),
        ne(ivStockLevel.qtyOnHand, 0n),
      ),
    );
  return new Map(rows.map((r) => [r.itemId, r.qtyOnHand]));
}

const tracked = (items: Iterable<{ id: string; tracking: string }>) =>
  [...items].filter((i) => i.tracking !== 'none').map((i) => i.id);

/** The tracked items among those of a sheet. */
async function trackedOnSheet(tx: NodePgDatabase, itemIds: string[]) {
  return itemIds.length
    ? tracked((await stockItems(tx, itemIds)).values())
    : [];
}

/**
 * Stock check: a sheet lists what the books show, the counter fills in what is there, and posting turns the
 * differences into one adjustment. Editable until posted.
 */
@Injectable()
export class CountsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly stock: StockService,
  ) {}

  async list(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        ivCountSheet,
        query,
        {
          fields: {
            status: ivCountSheet.status,
            sheetDate: ivCountSheet.sheetDate,
            warehouseId: ivCountSheet.warehouseId,
            createdAt: ivCountSheet.createdAt,
          },
          searchFields: ['status'],
          defaultSort: { field: 'createdAt', direction: 'desc' },
        },
        warehouseInScope(ivCountSheet.warehouseId, scope),
      ),
    );
  }

  async create(tenant: TenantContext, dto: CreateCountSheetDto) {
    const id = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const branchId = await branchOfWarehouses(tx, [dto.warehouseId]);
        await this.access.assertCanPost(tenant, branchId);
        const system = await onHand(tx, dto.warehouseId);
        for (const itemId of dto.itemIds ?? [])
          if (!system.has(itemId)) system.set(itemId, 0n);
        if (system.size === 0)
          throw new BadRequestException(
            'Nothing is in stock here: name the items to count',
          );
        const items = await stockItems(tx, [...system.keys()]);
        const [sheet] = await tx
          .insert(ivCountSheet)
          .values({
            warehouseId: dto.warehouseId,
            sheetDate: dto.sheetDate,
            narration: dto.narration,
            createdBy: tenant.userId,
          })
          .returning();
        await tx.insert(ivCountLine).values(
          [...system].map(([itemId, systemQty]) => ({
            sheetId: sheet.id,
            itemId,
            systemQty,
          })),
        );
        await snapshotLots(
          tx,
          sheet.id,
          dto.warehouseId,
          tracked(items.values()),
        );
        return sheet.id;
      }),
    );
    return this.get(tenant, id);
  }

  /** The sheet with the variance of each counted line: counted less what the books showed. */
  async get(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const sheet = await this.visible(tenant, db, id);
      const lines = await db
        .select({
          itemId: ivCountLine.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          unit: ivUom.code,
          scale: ivUom.qtyScale,
          system: ivCountLine.systemQty,
          counted: ivCountLine.countedQty,
        })
        .from(ivCountLine)
        .innerJoin(ivItem, eq(ivItem.id, ivCountLine.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .where(eq(ivCountLine.sheetId, id))
        .orderBy(asc(ivItem.name));
      const lots = await sheetLots(db, id);
      return {
        ...sheet,
        lines: lines.map(({ scale, system, counted, ...l }) => ({
          ...l,
          lots: lots
            .filter((x) => x.itemId === l.itemId)
            .map((x) => ({
              lotId: x.lotId,
              lotNo: x.lotNo,
              imei2: x.imei2,
              systemQty: formatQuantity(x.system, scale),
              countedQty:
                x.counted === null ? null : formatQuantity(x.counted, scale),
            })),
          systemQty: formatQuantity(system, scale),
          countedQty: counted === null ? null : formatQuantity(counted, scale),
          variance:
            counted === null ? null : formatQuantity(counted - system, scale),
        })),
      };
    });
  }

  async putLines(tenant: TenantContext, id: string, dto: CountLinesDto) {
    await this.edit(tenant, id, async (tx, warehouseId) => {
      const items = await stockItems(
        tx,
        dto.lines.map((l) => l.itemId),
      );
      const system = await onHand(tx, warehouseId);
      // An item first named here gets its lots listed before they are counted.
      const before = await tx
        .select({ itemId: ivCountLine.itemId })
        .from(ivCountLine)
        .where(eq(ivCountLine.sheetId, id));
      // Lots are listed only for items new to the sheet: saving must not move what the others were counted against.
      const onSheet = new Set(before.map((l) => l.itemId));
      await snapshotLots(
        tx,
        id,
        warehouseId,
        tracked(items.values()).filter((itemId) => !onSheet.has(itemId)),
      );
      for (const line of dto.lines) {
        const item = items.get(line.itemId)!;
        let countedQty: bigint | null = null;
        if (item.tracking !== 'none') {
          const found =
            line.countedQty == null && !line.lots?.length
              ? null
              : (line.lots ?? []);
          countedQty = await countLots(tx, id, item, found);
          // A total without the units behind it would write every one of them off.
          if (
            line.countedQty != null &&
            parseQuantity(line.countedQty, item.scale) !== countedQty
          )
            throw new BadRequestException(
              `${item.name}: name the units counted; they must add up to the quantity`,
            );
        } else if (line.countedQty != null) {
          try {
            countedQty = parseQuantity(line.countedQty, item.scale);
          } catch (e) {
            throw new BadRequestException((e as Error).message);
          }
        }
        await tx
          .insert(ivCountLine)
          .values({
            sheetId: id,
            itemId: line.itemId,
            systemQty: system.get(line.itemId) ?? 0n,
            countedQty,
          })
          .onConflictDoUpdate({
            target: [ivCountLine.sheetId, ivCountLine.itemId],
            set: { countedQty },
          });
      }
    });
    return this.get(tenant, id);
  }

  /** Takes the book quantities afresh, for stock that moved after the sheet was drawn up. */
  async refresh(tenant: TenantContext, id: string) {
    await this.edit(tenant, id, async (tx, warehouseId) => {
      const system = await onHand(tx, warehouseId);
      const lines = await tx
        .select({ itemId: ivCountLine.itemId })
        .from(ivCountLine)
        .where(eq(ivCountLine.sheetId, id));
      for (const { itemId } of lines)
        await tx
          .update(ivCountLine)
          .set({ systemQty: system.get(itemId) ?? 0n })
          .where(
            and(eq(ivCountLine.sheetId, id), eq(ivCountLine.itemId, itemId)),
          );
      const lots = await trackedOnSheet(
        tx,
        lines.map((l) => l.itemId),
      );
      await snapshotLots(tx, id, warehouseId, lots);
    });
    return this.get(tenant, id);
  }

  async remove(tenant: TenantContext, id: string) {
    await this.edit(tenant, id, async (tx) => {
      await tx.delete(ivCountSheet).where(eq(ivCountSheet.id, id));
    });
    return { ok: true };
  }

  /** Adjusts stock by the variances. Refused when stock moved since the sheet was drawn up. */
  async post(tenant: TenantContext, id: string) {
    await this.edit(tenant, id, async (tx, warehouseId) => {
      const lines = (
        await tx.select().from(ivCountLine).where(eq(ivCountLine.sheetId, id))
      ).filter((l) => l.countedQty !== null);
      if (lines.length === 0)
        throw new BadRequestException('Enter the counted quantities first');
      const items = await stockItems(
        tx,
        lines.map((l) => l.itemId),
      );
      const [settings] = await tx.select().from(ivSettings).for('update');
      // No stock document has been posted yet, so the books are empty in every currency.
      const levels = settings.currency
        ? await lockLevels(
            tx,
            lines.map((l) => ({ itemId: l.itemId, warehouseId })),
            settings.currency,
          )
        : new Map<string, { qty: bigint }>();
      for (const l of lines) {
        const now = levels.get(levelKey({ itemId: l.itemId, warehouseId }));
        if ((now?.qty ?? 0n) !== l.systemQty)
          throw new ConflictException(
            `Stock of ${items.get(l.itemId)!.name} moved since counting: refresh the sheet`,
          );
      }
      const [sheet] = await tx
        .select()
        .from(ivCountSheet)
        .where(eq(ivCountSheet.id, id));
      const plain = lines.filter(
        (l) =>
          items.get(l.itemId)!.tracking === 'none' &&
          l.countedQty !== l.systemQty,
      );
      const byLot = settings.currency
        ? await lotVariances(
            tx,
            id,
            warehouseId,
            [...items.values()].filter((i) => i.tracking !== 'none'),
            settings.currency,
          )
        : [];
      const variances = [
        ...plain.map((l) => ({
          itemId: l.itemId,
          warehouseId,
          quantity: formatQuantity(
            l.countedQty! - l.systemQty,
            items.get(l.itemId)!.scale,
          ),
        })),
        ...byLot,
      ];
      const document = variances.length
        ? await this.stock.postWithin(tenant, tx, 'adjustment', {
            documentDate: sheet.sheetDate,
            narration: sheet.narration ?? 'Stock count',
            idempotencyKey: `count:${id}`,
            lines: variances,
          })
        : undefined;
      await tx
        .update(ivCountSheet)
        .set({ status: 'posted', documentId: document?.id })
        .where(eq(ivCountSheet.id, id));
    });
    return this.get(tenant, id);
  }

  private async visible(tenant: TenantContext, db: NodePgDatabase, id: string) {
    const scope = await this.access.scope(tenant);
    const [sheet] = await db
      .select()
      .from(ivCountSheet)
      .where(
        and(
          inArray(ivCountSheet.id, [id]),
          ...warehouseInScope(ivCountSheet.warehouseId, scope),
        ),
      );
    return assertFound(sheet, 'Count sheet');
  }

  /** Runs a change on an open sheet, locked so two changes cannot interleave. */
  private async edit(
    tenant: TenantContext,
    id: string,
    work: (tx: NodePgDatabase, warehouseId: string) => Promise<void>,
  ) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const sheet = await this.visible(tenant, tx, id);
        const [locked] = await tx
          .select()
          .from(ivCountSheet)
          .where(eq(ivCountSheet.id, id))
          .for('update');
        if (locked.status !== 'open')
          throw new ConflictException('This count sheet is already posted');
        await this.access.assertCanPost(
          tenant,
          await branchOfWarehouses(tx, [sheet.warehouseId]),
        );
        await work(tx, sheet.warehouseId);
      }),
    );
  }
}
