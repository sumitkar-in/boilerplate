import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  lte,
  sql,
  type SQL,
} from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { StockLedgerQueryDto, StockQueryDto } from './dto/stock-query.dto';
import { formatQuantity } from './domain/quantity';
import { ivItem } from './entities/item';
import { ivDocument, ivStockLevel, ivStockMove } from './entities/stock';
import { ivTransfer } from './entities/transfer';
import { ivUom } from './entities/uom';
import { ivWarehouse } from './entities/warehouse';
import { warehouseInScope } from './stock-access';

/** Reads of the stock ledger, limited to the branches the user may see. */
@Injectable()
export class StockQueryService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  async documents(tenant: TenantContext, query: ListQueryDto) {
    const scope = await this.access.scope(tenant);
    const mine: SQL[] =
      scope === null ? [] : [sql`${ivDocument.branchId} IN ${[...scope]}`];
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        ivDocument,
        query,
        {
          fields: {
            type: ivDocument.type,
            number: ivDocument.number,
            documentDate: ivDocument.documentDate,
            createdAt: ivDocument.createdAt,
          },
          searchFields: ['number', 'type'],
          defaultSort: { field: 'createdAt', direction: 'desc' },
        },
        mine,
      ),
    );
  }

  async document(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [doc] = await db
        .select()
        .from(ivDocument)
        .where(eq(ivDocument.id, id));
      assertFound(
        doc && (scope === null || scope.includes(doc.branchId!))
          ? doc
          : undefined,
        'Stock document',
      );
      const lines = await db
        .select({
          lineNo: ivStockMove.lineNo,
          itemId: ivStockMove.itemId,
          item: ivItem.name,
          warehouseId: ivStockMove.warehouseId,
          warehouse: ivWarehouse.name,
          qty: ivStockMove.qtyDelta,
          value: ivStockMove.valueDeltaMinor,
          scale: ivUom.qtyScale,
          unit: ivUom.code,
        })
        .from(ivStockMove)
        .innerJoin(ivItem, eq(ivItem.id, ivStockMove.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivStockMove.warehouseId))
        .where(eq(ivStockMove.documentId, id))
        .orderBy(asc(ivStockMove.lineNo));
      return {
        ...doc,
        lines: lines.map(({ qty, value, scale, ...l }) => ({
          ...l,
          quantity: formatQuantity(qty, scale),
          valueMinor: value.toString(),
        })),
      };
    });
  }

  /** What is in stock now, per item and warehouse. */
  async onHand(tenant: TenantContext, q: StockQueryDto) {
    const scope = await this.access.scope(tenant);
    const where = and(
      sql`(${ivStockLevel.qtyOnHand} <> 0 OR ${ivStockLevel.valueMinor} <> 0)`,
      q.itemId ? eq(ivStockLevel.itemId, q.itemId) : undefined,
      q.warehouseId ? eq(ivStockLevel.warehouseId, q.warehouseId) : undefined,
      ...warehouseInScope(ivStockLevel.warehouseId, scope),
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({
          itemId: ivStockLevel.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          warehouseId: ivStockLevel.warehouseId,
          warehouse: ivWarehouse.name,
          qty: ivStockLevel.qtyOnHand,
          value: ivStockLevel.valueMinor,
          currency: ivStockLevel.currency,
          scale: ivUom.qtyScale,
          unit: ivUom.code,
        })
        .from(ivStockLevel)
        .innerJoin(ivItem, eq(ivItem.id, ivStockLevel.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivStockLevel.warehouseId))
        .where(where)
        .orderBy(asc(ivItem.name), asc(ivWarehouse.name))
        .limit(q.limit)
        .offset(q.offset);
      const [{ n }] = await db
        .select({ n: count() })
        .from(ivStockLevel)
        .where(where);
      const [{ total }] = await db
        .select({
          total: sql<string>`coalesce(sum(${ivStockLevel.valueMinor}), 0)::text`,
        })
        .from(ivStockLevel)
        .where(where);
      return {
        rows: rows.map(({ qty, value, scale, ...r }) => ({
          ...r,
          quantity: formatQuantity(qty, scale),
          valueMinor: value.toString(),
        })),
        total: n,
        limit: q.limit,
        offset: q.offset,
        totalValueMinor: total,
      };
    });
  }

  /** The card of one item in one warehouse, newest first, with the balance after each move. */
  async ledger(tenant: TenantContext, q: StockLedgerQueryDto) {
    const scope = await this.access.scope(tenant);
    const where = and(
      eq(ivStockMove.itemId, q.itemId),
      eq(ivStockMove.warehouseId, q.warehouseId),
      ...warehouseInScope(ivStockMove.warehouseId, scope),
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      // The balance runs in posting order, which is the order the average was computed in.
      const running = sql`OVER (ORDER BY ${ivDocument.createdAt}, ${ivStockMove.lineNo})`;
      const rows = await db
        .select({
          documentId: ivDocument.id,
          number: ivDocument.number,
          type: ivDocument.type,
          date: ivStockMove.moveDate,
          qty: ivStockMove.qtyDelta,
          value: ivStockMove.valueDeltaMinor,
          balanceQty: sql<string>`(sum(${ivStockMove.qtyDelta}) ${running})::text`,
          balanceValue: sql<string>`(sum(${ivStockMove.valueDeltaMinor}) ${running})::text`,
          scale: ivUom.qtyScale,
        })
        .from(ivStockMove)
        .innerJoin(ivDocument, eq(ivDocument.id, ivStockMove.documentId))
        .innerJoin(ivItem, eq(ivItem.id, ivStockMove.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .where(where)
        .orderBy(desc(ivDocument.createdAt), desc(ivStockMove.lineNo))
        .limit(q.limit)
        .offset(q.offset);
      const [{ n }] = await db
        .select({ n: count() })
        .from(ivStockMove)
        .where(where);
      return {
        rows: rows.map(
          ({ qty, value, scale, balanceQty, balanceValue, ...r }) => ({
            ...r,
            quantity: formatQuantity(qty, scale),
            valueMinor: value.toString(),
            balanceQuantity: formatQuantity(BigInt(balanceQty), scale),
            balanceValueMinor: balanceValue,
          }),
        ),
        total: n,
        limit: q.limit,
        offset: q.offset,
      };
    });
  }

  /** INV-6 / I-12: stock valuation as of a date, computed over moves (never a stored snapshot). */
  async valuation(
    tenant: TenantContext,
    q: {
      asOf?: string;
      itemId?: string;
      warehouseId?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    const asOf = q.asOf ?? new Date().toISOString().slice(0, 10);
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
    const offset = Math.max(q.offset ?? 0, 0);
    const scope = await this.access.scope(tenant);
    const where = and(
      lte(ivStockMove.moveDate, asOf),
      q.itemId ? eq(ivStockMove.itemId, q.itemId) : undefined,
      q.warehouseId ? eq(ivStockMove.warehouseId, q.warehouseId) : undefined,
      ...warehouseInScope(ivStockMove.warehouseId, scope),
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const grouped = await db
        .select({
          itemId: ivStockMove.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          warehouseId: ivStockMove.warehouseId,
          warehouse: ivWarehouse.name,
          currency: ivStockMove.currency,
          scale: ivUom.qtyScale,
          unit: ivUom.code,
          qty: sql<string>`sum(${ivStockMove.qtyDelta})::text`,
          value: sql<string>`sum(${ivStockMove.valueDeltaMinor})::text`,
        })
        .from(ivStockMove)
        .innerJoin(ivItem, eq(ivItem.id, ivStockMove.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivStockMove.warehouseId))
        .where(where)
        .groupBy(
          ivStockMove.itemId,
          ivItem.sku,
          ivItem.name,
          ivStockMove.warehouseId,
          ivWarehouse.name,
          ivStockMove.currency,
          ivUom.qtyScale,
          ivUom.code,
        )
        .having(
          sql`sum(${ivStockMove.qtyDelta}) <> 0 OR sum(${ivStockMove.valueDeltaMinor}) <> 0`,
        )
        .orderBy(asc(ivItem.name), asc(ivWarehouse.name));

      let totalValueMinor = 0n;
      for (const r of grouped) totalValueMinor += BigInt(r.value);
      const page = grouped.slice(offset, offset + limit);
      return {
        asOf,
        rows: page.map(({ qty, value, scale, ...r }) => ({
          ...r,
          quantity: formatQuantity(BigInt(qty), scale),
          valueMinor: value,
        })),
        total: grouped.length,
        limit,
        offset,
        totalValueMinor: totalValueMinor.toString(),
      };
    });
  }

  /** INV-6: items at or below their configured reorder level. */
  async reorder(
    tenant: TenantContext,
    q: { warehouseId?: string; limit?: number; offset?: number },
  ) {
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
    const offset = Math.max(q.offset ?? 0, 0);
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const levelFilter = and(
        q.warehouseId ? eq(ivStockLevel.warehouseId, q.warehouseId) : undefined,
        ...warehouseInScope(ivStockLevel.warehouseId, scope),
      );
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
        .where(levelFilter)
        .groupBy(ivStockLevel.itemId);
      const stockMap = new Map(stocks.map((s) => [s.itemId, BigInt(s.qty)]));

      const low = items
        .map((it) => {
          const onHand = stockMap.get(it.itemId) ?? 0n;
          const level = BigInt(it.reorderLevel ?? '0');
          return { ...it, onHand, level };
        })
        .filter((it) => it.onHand <= it.level);

      const page = low.slice(offset, offset + limit);
      return {
        rows: page.map((r) => ({
          itemId: r.itemId,
          sku: r.sku,
          item: r.item,
          unit: r.unit,
          quantityOnHand: formatQuantity(r.onHand, r.scale),
          reorderLevel: formatQuantity(r.level, r.scale),
          reorderQuantity: r.reorderQty
            ? formatQuantity(BigInt(r.reorderQty), r.scale)
            : null,
        })),
        total: low.length,
        limit,
        offset,
      };
    });
  }

  /** INV-6: stock currently sitting in the virtual in-transit warehouse. */
  async inTransit(
    tenant: TenantContext,
    q: { limit?: number; offset?: number },
  ) {
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
    const offset = Math.max(q.offset ?? 0, 0);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [transitWh] = await db
        .select({ id: ivWarehouse.id })
        .from(ivWarehouse)
        .where(eq(ivWarehouse.isTransit, true))
        .limit(1);
      if (!transitWh) {
        return { rows: [], total: 0, limit, offset, totalValueMinor: '0' };
      }
      const where = and(
        eq(ivStockLevel.warehouseId, transitWh.id),
        sql`(${ivStockLevel.qtyOnHand} <> 0 OR ${ivStockLevel.valueMinor} <> 0)`,
      );
      const rows = await db
        .select({
          itemId: ivStockLevel.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          qty: ivStockLevel.qtyOnHand,
          value: ivStockLevel.valueMinor,
          currency: ivStockLevel.currency,
          scale: ivUom.qtyScale,
          unit: ivUom.code,
        })
        .from(ivStockLevel)
        .innerJoin(ivItem, eq(ivItem.id, ivStockLevel.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .where(where)
        .orderBy(asc(ivItem.name))
        .limit(limit)
        .offset(offset);
      const [{ n }] = await db
        .select({ n: count() })
        .from(ivStockLevel)
        .where(where);
      const [{ total }] = await db
        .select({
          total: sql<string>`coalesce(sum(${ivStockLevel.valueMinor}), 0)::text`,
        })
        .from(ivStockLevel)
        .where(where);
      return {
        rows: rows.map(({ qty, value, scale, ...r }) => ({
          ...r,
          quantity: formatQuantity(qty, scale),
          valueMinor: value.toString(),
        })),
        total: n,
        limit,
        offset,
        totalValueMinor: total,
      };
    });
  }

  /** INV-6: transfer register with optional status and dispatch date range. */
  async transferRegister(
    tenant: TenantContext,
    q: {
      status?: string;
      from?: string;
      to?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
    const offset = Math.max(q.offset ?? 0, 0);
    const where = and(
      q.status ? eq(ivTransfer.status, q.status) : undefined,
      q.from ? gte(ivTransfer.dispatchDate, q.from) : undefined,
      q.to ? lte(ivTransfer.dispatchDate, q.to) : undefined,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const whs = await db
        .select({ id: ivWarehouse.id, name: ivWarehouse.name })
        .from(ivWarehouse);
      const whMap = new Map(whs.map((w) => [w.id, w.name]));
      const rows = await db
        .select()
        .from(ivTransfer)
        .where(where)
        .orderBy(desc(ivTransfer.dispatchDate), desc(ivTransfer.createdAt))
        .limit(limit)
        .offset(offset);
      const [{ n }] = await db
        .select({ n: count() })
        .from(ivTransfer)
        .where(where);
      return {
        rows: rows.map((r) => ({
          ...r,
          fromWarehouse: whMap.get(r.fromWarehouseId) ?? r.fromWarehouseId,
          toWarehouse: whMap.get(r.toWarehouseId) ?? r.toWarehouseId,
        })),
        total: n,
        limit,
        offset,
      };
    });
  }
}
