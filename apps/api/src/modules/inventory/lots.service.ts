import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, count, eq, gt, ilike, sql, type SQL } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LotRuleError, sanitizeLotAttributes } from './domain/lots';
import { formatQuantity } from './domain/quantity';
import type {
  AvailableLotsQueryDto,
  CreateLotFieldDto,
  LotListQueryDto,
  NearExpiryQueryDto,
  UpdateLotDto,
  UpdateLotFieldDto,
} from './dto/lots.dto';
import { ivItem } from './entities/item';
import { ivLot, ivLotField, ivLotLevel } from './entities/lot';
import { ivSettings } from './entities/settings';
import { ivUom } from './entities/uom';
import { ivWarehouse } from './entities/warehouse';
import { warehouseInScope } from './stock-access';

const today = sql<string>`to_char(current_date, 'YYYY-MM-DD')`;
const daysLeft = sql<number>`(${ivLot.expiryDate} - current_date)::int`;

/** Lots of tracked items: their extra fields, what is available to sell, and what is about to expire. */
@Injectable()
export class LotsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  fields(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(ivLotField).orderBy(asc(ivLotField.label)),
    );
  }

  createField(tenant: TenantContext, dto: CreateLotFieldDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db.insert(ivLotField).values(dto).returning();
      return row;
    });
  }

  updateField(tenant: TenantContext, id: string, dto: UpdateLotFieldDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(ivLotField)
        .set(dto)
        .where(eq(ivLotField.id, id))
        .returning();
      return assertFound(row, 'Lot field');
    });
  }

  async settings(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ nearExpiryDays: ivSettings.nearExpiryDays })
        .from(ivSettings);
      return row;
    });
  }

  async setSettings(tenant: TenantContext, nearExpiryDays: number) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await db
        .update(ivSettings)
        .set({ nearExpiryDays, updatedAt: new Date() });
      return { nearExpiryDays };
    });
  }

  /** Lots of one item, newest first, with the quantity on hand across warehouses. */
  async list(tenant: TenantContext, q: LotListQueryDto) {
    const where: SQL | undefined = and(
      q.itemId ? eq(ivLot.itemId, q.itemId) : undefined,
      q.search
        ? ilike(ivLot.lotNo, `%${q.search.replace(/[%_]/g, '')}%`)
        : undefined,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({
          id: ivLot.id,
          itemId: ivLot.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          lotNo: ivLot.lotNo,
          expiryDate: ivLot.expiryDate,
          mfgDate: ivLot.mfgDate,
          unitCostMinor: sql<string | null>`${ivLot.unitCostMinor}::text`,
          salePriceMinor: sql<string | null>`${ivLot.salePriceMinor}::text`,
          attributes: ivLot.attributes,
          qty: sql<bigint>`coalesce((select sum(l.qty_on_hand) from iv_lot_levels l where l.lot_id = ${ivLot.id}), 0)`,
          scale: ivUom.qtyScale,
        })
        .from(ivLot)
        .innerJoin(ivItem, eq(ivItem.id, ivLot.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .where(where)
        .orderBy(sql`${ivLot.createdAt} desc`)
        .limit(q.limit)
        .offset(q.offset);
      const [{ total }] = await db
        .select({ total: count() })
        .from(ivLot)
        .where(where);
      return {
        rows: rows.map(({ qty, scale, ...r }) => ({
          ...r,
          quantity: formatQuantity(BigInt(qty), scale),
        })),
        total,
        limit: q.limit,
        offset: q.offset,
      };
    });
  }

  async updateLot(tenant: TenantContext, id: string, dto: UpdateLotDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const set: Partial<typeof ivLot.$inferInsert> = {
          updatedAt: new Date(),
        };
        if (dto.salePriceMinor !== undefined)
          set.salePriceMinor =
            dto.salePriceMinor === null ? null : BigInt(dto.salePriceMinor);
        if (dto.attributes !== undefined) {
          const defs = await tx.select().from(ivLotField);
          try {
            set.attributes = sanitizeLotAttributes(
              defs.map((d) => ({
                code: d.code,
                kind: d.kind as 'text' | 'number' | 'date',
                isActive: d.isActive,
              })),
              dto.attributes,
            );
          } catch (e) {
            if (e instanceof LotRuleError)
              throw new BadRequestException(e.message);
            throw e;
          }
        }
        const [row] = await tx
          .update(ivLot)
          .set(set)
          .where(eq(ivLot.id, id))
          .returning({ id: ivLot.id });
        return assertFound(row, 'Lot');
      }),
    );
  }

  /**
   * What can be picked at a warehouse: lots with stock, the earliest expiry first (first expiry, first out), each
   * with the price to sell at (the lot's own, else the item's) and whether it has expired.
   */
  async available(tenant: TenantContext, q: AvailableLotsQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({
          lotId: ivLot.id,
          lotNo: ivLot.lotNo,
          expiryDate: ivLot.expiryDate,
          daysToExpiry: daysLeft,
          unitCostMinor: sql<string | null>`${ivLot.unitCostMinor}::text`,
          salePriceMinor: sql<
            string | null
          >`coalesce(${ivLot.salePriceMinor}, ${ivItem.salePriceMinor}::bigint)::text`,
          attributes: ivLot.attributes,
          qty: ivLotLevel.qtyOnHand,
          scale: ivUom.qtyScale,
        })
        .from(ivLotLevel)
        .innerJoin(ivLot, eq(ivLot.id, ivLotLevel.lotId))
        .innerJoin(ivItem, eq(ivItem.id, ivLot.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .where(
          and(
            eq(ivLot.itemId, q.itemId),
            eq(ivLotLevel.warehouseId, q.warehouseId),
            gt(ivLotLevel.qtyOnHand, 0n),
            ...warehouseInScope(ivLotLevel.warehouseId, scope),
          ),
        )
        .orderBy(sql`${ivLot.expiryDate} asc nulls last`, asc(ivLot.createdAt));
      return rows.map(({ qty, scale, daysToExpiry, ...r }) => ({
        ...r,
        quantity: formatQuantity(qty, scale),
        daysToExpiry,
        expired: daysToExpiry !== null && daysToExpiry < 0,
      }));
    });
  }

  /** Lots with stock that expire within the window, soonest first; lots already expired come first. */
  async nearExpiry(tenant: TenantContext, q: NearExpiryQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [cfg] = await db
        .select({ days: ivSettings.nearExpiryDays })
        .from(ivSettings);
      const days = q.days ?? cfg.days;
      const where = and(
        gt(ivLotLevel.qtyOnHand, 0n),
        sql`${ivLot.expiryDate} IS NOT NULL`,
        sql`${ivLot.expiryDate} <= current_date + ${days}::int`,
        q.warehouseId ? eq(ivLotLevel.warehouseId, q.warehouseId) : undefined,
        ...warehouseInScope(ivLotLevel.warehouseId, scope),
      );
      const rows = await db
        .select({
          lotId: ivLot.id,
          lotNo: ivLot.lotNo,
          sku: ivItem.sku,
          item: ivItem.name,
          warehouse: ivWarehouse.name,
          expiryDate: ivLot.expiryDate,
          daysLeft,
          qty: ivLotLevel.qtyOnHand,
          value: ivLotLevel.valueMinor,
          currency: ivLotLevel.currency,
          scale: ivUom.qtyScale,
          unit: ivUom.code,
        })
        .from(ivLotLevel)
        .innerJoin(ivLot, eq(ivLot.id, ivLotLevel.lotId))
        .innerJoin(ivItem, eq(ivItem.id, ivLot.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivLotLevel.warehouseId))
        .where(where)
        .orderBy(asc(ivLot.expiryDate), asc(ivItem.name))
        .limit(q.limit)
        .offset(q.offset);
      const [{ n, total }] = await db
        .select({
          n: count(),
          total: sql<string>`coalesce(sum(${ivLotLevel.valueMinor}), 0)::text`,
        })
        .from(ivLotLevel)
        .innerJoin(ivLot, eq(ivLot.id, ivLotLevel.lotId))
        .where(where);
      const [{ asOf }] = await db.select({ asOf: today }).from(ivSettings);
      return {
        days,
        asOf,
        rows: rows.map(({ qty, value, scale, daysLeft: left, ...r }) => ({
          ...r,
          daysLeft: left,
          expired: left < 0,
          quantity: formatQuantity(qty, scale),
          valueMinor: value.toString(),
        })),
        total: n,
        totalValueMinor: total,
        limit: q.limit,
        offset: q.offset,
      };
    });
  }
}
