import { Injectable, Logger } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { EventsService } from '../../../core/events/events.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { ivItem } from '../entities/item';
import { ivStockLevel, ivStockMove } from '../entities/stock';

export interface StockVerifyFinding {
  kind: 'level_mismatch';
  itemId: string;
  warehouseId: string;
  expectedQty: string;
  actualQty: string;
  expectedValueMinor: string;
  actualValueMinor: string;
}

@Injectable()
export class StockVerifyService {
  private readonly logger = new Logger(StockVerifyService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
  ) {}

  async verify(
    tenant: Pick<TenantContext, 'tenantId' | 'schemaName'>,
  ): Promise<{ findings: StockVerifyFinding[]; lowStockCount: number }> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const moveTotals = await db
        .select({
          itemId: ivStockMove.itemId,
          warehouseId: ivStockMove.warehouseId,
          qty: sql<string>`sum(${ivStockMove.qtyDelta})::text`,
          value: sql<string>`sum(${ivStockMove.valueDeltaMinor})::text`,
        })
        .from(ivStockMove)
        .groupBy(ivStockMove.itemId, ivStockMove.warehouseId);

      const levels = await db.select().from(ivStockLevel);
      const levelMap = new Map(
        levels.map((l) => [`${l.itemId}:${l.warehouseId}`, l]),
      );

      const findings: StockVerifyFinding[] = [];
      for (const m of moveTotals) {
        const lvl = levelMap.get(`${m.itemId}:${m.warehouseId}`);
        const actualQty = lvl ? lvl.qtyOnHand.toString() : '0';
        const actualVal = lvl ? lvl.valueMinor.toString() : '0';
        if (m.qty !== actualQty || m.value !== actualVal) {
          findings.push({
            kind: 'level_mismatch',
            itemId: m.itemId,
            warehouseId: m.warehouseId,
            expectedQty: m.qty,
            actualQty,
            expectedValueMinor: m.value,
            actualValueMinor: actualVal,
          });
        }
      }

      if (findings.length > 0) {
        this.logger.warn(
          `Tenant ${tenant.tenantId}: ${findings.length} stock level mismatches`,
        );
      }

      // Check reorder thresholds and emit inventory.stock.low outbox events
      const reorderItems = await db
        .select({
          id: ivItem.id,
          sku: ivItem.sku,
          name: ivItem.name,
          reorderLevel: ivItem.reorderLevel,
          reorderQty: ivItem.reorderQty,
        })
        .from(ivItem)
        .where(
          and(
            eq(ivItem.isActive, true),
            eq(ivItem.isStocked, true),
            sql`${ivItem.reorderLevel} IS NOT NULL`,
          ),
        );

      let lowStockCount = 0;
      if (reorderItems.length > 0) {
        const totals = await db
          .select({
            itemId: ivStockLevel.itemId,
            qty: sql<string>`coalesce(sum(${ivStockLevel.qtyOnHand}), 0)::text`,
          })
          .from(ivStockLevel)
          .groupBy(ivStockLevel.itemId);
        const totalMap = new Map(totals.map((t) => [t.itemId, BigInt(t.qty)]));

        await db.transaction(async (tx) => {
          for (const it of reorderItems) {
            const onHand = totalMap.get(it.id) ?? 0n;
            const threshold = BigInt(it.reorderLevel ?? '0');
            if (onHand <= threshold) {
              lowStockCount += 1;
              await this.events.publish(tx, {
                type: 'inventory.stock.low',
                payload: {
                  itemId: it.id,
                  sku: it.sku,
                  name: it.name,
                  qtyOnHand: onHand.toString(),
                  reorderLevel: threshold.toString(),
                  reorderQty: it.reorderQty ?? null,
                },
              });
            }
          }
        });
      }

      return { findings, lowStockCount };
    });
  }
}
