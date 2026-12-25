import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { formatQuantity } from './domain/quantity';
import { ivItem } from './entities/item';
import { ivStockLevel } from './entities/stock';
import { ivUom } from './entities/uom';
import { ivWarehouse } from './entities/warehouse';
import { ItemsService } from './items.service';

export interface StockFilter {
  itemId?: string;
  branchId?: string;
  warehouseId?: string;
}

export interface StockBalanceRow {
  itemId: string;
  sku: string;
  item: string;
  branchId: string | null;
  warehouseId: string;
  warehouse: string;
  qtyOnHand: string;
  quantity: string;
  valueMinor: string;
  currency: string;
}

/**
 * I-12 (ADR 0090): Public read surface for other modules (sales, purchases, transfers,
 * valuation reports) to query stock on hand, stock value, and effective item tax codes
 * from one source.
 */
@Injectable()
export class InventoryPort {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly items: ItemsService,
  ) {}

  async stockOnHand(
    tenant: TenantContext,
    filter: StockFilter = {},
  ): Promise<StockBalanceRow[]> {
    const where = and(
      sql`(${ivStockLevel.qtyOnHand} <> 0 OR ${ivStockLevel.valueMinor} <> 0)`,
      filter.itemId ? eq(ivStockLevel.itemId, filter.itemId) : undefined,
      filter.warehouseId
        ? eq(ivStockLevel.warehouseId, filter.warehouseId)
        : undefined,
      filter.branchId ? eq(ivWarehouse.branchId, filter.branchId) : undefined,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({
          itemId: ivStockLevel.itemId,
          sku: ivItem.sku,
          item: ivItem.name,
          branchId: ivWarehouse.branchId,
          warehouseId: ivStockLevel.warehouseId,
          warehouse: ivWarehouse.name,
          qtyOnHand: ivStockLevel.qtyOnHand,
          scale: ivUom.qtyScale,
          valueMinor: ivStockLevel.valueMinor,
          currency: ivStockLevel.currency,
        })
        .from(ivStockLevel)
        .innerJoin(ivItem, eq(ivItem.id, ivStockLevel.itemId))
        .innerJoin(ivUom, eq(ivUom.id, ivItem.baseUomId))
        .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivStockLevel.warehouseId))
        .where(where);
      return rows.map(({ qtyOnHand, scale, valueMinor, ...rest }) => ({
        ...rest,
        qtyOnHand: qtyOnHand.toString(),
        quantity: formatQuantity(qtyOnHand, scale),
        valueMinor: valueMinor.toString(),
      }));
    });
  }

  async stockValue(
    tenant: TenantContext,
    filter: StockFilter = {},
  ): Promise<{ totalValueMinor: string; currency: string | null }> {
    const rows = await this.stockOnHand(tenant, filter);
    let total = 0n;
    let currency: string | null = null;
    for (const r of rows) {
      total += BigInt(r.valueMinor);
      currency ??= r.currency;
    }
    return { totalValueMinor: total.toString(), currency };
  }

  /** Every item's code, for files that name items by SKU. */
  itemSkus(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ id: ivItem.id, sku: ivItem.sku }).from(ivItem),
    );
  }

  effectiveTaxCode(tx: NodePgDatabase, itemId: string, asOfDate: string) {
    return this.items.effectiveTaxCode(tx, itemId, asOfDate);
  }
}
