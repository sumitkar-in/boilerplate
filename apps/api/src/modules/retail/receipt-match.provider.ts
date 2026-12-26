import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { ReceiptMatch, ReceiptMatchStatus } from '@boilerplate/contracts';
import { asc, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { ReceiptMatchRegistry } from '../accounting';
import { purchaseStatus } from './domain/retail';
import {
  retailGrn,
  retailPurchase,
  retailPurchaseLine,
} from './entities/retail';

const STATUS: Record<ReturnType<typeof purchaseStatus>, ReceiptMatchStatus> = {
  open: 'pending',
  partly_received: 'partly',
  received: 'received',
};

/** Tells the purchase register how much of each retail purchase has arrived. */
@Injectable()
export class ReceiptMatchProvider implements OnModuleInit {
  constructor(
    private readonly registry: ReceiptMatchRegistry,
    private readonly tenantDb: TenantDbService,
    private readonly flags: FeatureFlagsService,
  ) {}

  onModuleInit() {
    this.registry.register(async (tenant, voucherIds) => {
      const out = new Map<string, ReceiptMatch>();
      // A tenant without retail has no retail tables to read.
      if (!(await this.flags.isEnabled(tenant.tenantId, 'retail'))) return out;
      await this.tenantDb.withTenantDb(
        { schemaName: tenant.schemaName },
        async (db) => {
          const purchases = await db
            .select({
              id: retailPurchase.id,
              voucherId: retailPurchase.voucherId,
            })
            .from(retailPurchase)
            .where(inArray(retailPurchase.voucherId, [...voucherIds]));
          if (!purchases.length) return;
          const ids = purchases.map((p) => p.id);
          const lines = await db
            .select()
            .from(retailPurchaseLine)
            .where(inArray(retailPurchaseLine.purchaseId, ids));
          const receipts = await db
            .select({
              purchaseId: retailGrn.purchaseId,
              number: retailGrn.number,
            })
            .from(retailGrn)
            .where(inArray(retailGrn.purchaseId, ids))
            .orderBy(asc(retailGrn.createdAt));
          for (const p of purchases) {
            const status = purchaseStatus(
              lines
                .filter((l) => l.purchaseId === p.id)
                .map((l) => ({
                  ordered: l.quantity,
                  received: l.receivedQuantity,
                })),
            );
            out.set(p.voucherId, {
              status: STATUS[status],
              receipts: receipts
                .filter((r) => r.purchaseId === p.id)
                .map((r) => r.number),
            });
          }
        },
      );
      return out;
    });
  }
}
