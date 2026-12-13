import { ConflictException, Injectable } from '@nestjs/common';
import {
  ACCOUNTING_FEATURE_KEY,
  type SystemLedgerRole,
} from '@boilerplate/contracts';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BranchAccessService } from '../../core/org';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { ivStockLevel } from './entities/stock';
import { ivWarehouse } from './entities/warehouse';
import { AccountingSettingsService, PostingService } from '../accounting';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { JournalLine } from './domain/stock-journal';

/** Posts the journal of a stock document into Accounting, inside the document's own transaction (ADR 0090). */
@Injectable()
export class StockJournalService {
  constructor(
    private readonly posting: PostingService,
    private readonly settings: AccountingSettingsService,
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  /** True when the tenant has Accounting on: only then does stock post to the books. */
  linked(tenant: TenantContext): boolean {
    return tenant.enabledFeatures.has(ACCOUNTING_FEATURE_KEY);
  }

  /**
   * Returns the voucher id, or null when the document changes no value. Refuses (409) when a needed ledger role
   * is unmapped or the date is in a locked period, which rolls the stock document back with it.
   */
  async post(
    tenant: TenantContext,
    tx: NodePgDatabase,
    doc: {
      id: string;
      type: string;
      number: string;
      date: string;
      branchId: string;
      currency: string;
      idempotencyKey: string;
      lines: JournalLine[];
    },
  ): Promise<string | null> {
    const lines = doc.lines;
    if (lines.length === 0) return null;
    const ledgers = new Map<SystemLedgerRole, string>();
    for (const role of new Set(lines.map((l) => l.role))) {
      ledgers.set(role, await this.settings.systemLedgerId(tx, role));
    }
    const result = await this.posting.postWithin(tx, {
      voucherTypeId: await this.settings.journalVoucherTypeId(tx),
      voucherDate: doc.date,
      currency: doc.currency,
      narration: `Stock ${doc.type} ${doc.number}`,
      branchId: doc.branchId,
      source: { type: 'inventory.document', id: doc.id },
      idempotencyKey: `stock:${doc.idempotencyKey}`,
      actorId: tenant.userId,
      lines: lines.map((l) => ({
        ledgerId: ledgers.get(l.role)!,
        side: l.side,
        minor: l.minor,
      })),
    });
    if (result.replayed) {
      throw new ConflictException('This stock journal was already posted');
    }
    return result.voucher.id;
  }

  /**
   * Stock value on the shelf against the inventory ledger. They agree once every document has been journalled;
   * documents posted before the link existed show up as a difference.
   */
  async reconcile(tenant: TenantContext) {
    // Totals span every branch, so a user limited to some branches (ADR 0092) is not shown them.
    if (!this.linked(tenant) || (await this.access.scope(tenant)) !== null) {
      return { linked: false as const };
    }
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      // The shelf (real warehouses) is the inventory ledger; stock on its way is the in-transit ledger.
      const sums = await db
        .select({
          transit: ivWarehouse.isTransit,
          total: sql<string>`coalesce(sum(${ivStockLevel.valueMinor}), 0)::text`,
        })
        .from(ivStockLevel)
        .innerJoin(ivWarehouse, eq(ivWarehouse.id, ivStockLevel.warehouseId))
        .groupBy(ivWarehouse.isTransit);
      const pick = (transit: boolean) =>
        BigInt(sums.find((r) => r.transit === transit)?.total ?? '0');
      const stock = pick(false);
      const onTheWay = pick(true);
      const [cur] = await db
        .select({ currency: ivStockLevel.currency })
        .from(ivStockLevel)
        .limit(1);
      const ledger = await this.settings.systemLedgerBalance(db, 'inventory');
      const transitLedger = await this.settings.systemLedgerBalance(
        db,
        'stock_in_transit',
      );
      const inSync =
        ledger !== null &&
        stock === ledger &&
        (transitLedger ?? 0n) === onTheWay;
      return {
        linked: true as const,
        mapped: ledger !== null,
        currency: cur?.currency ?? null,
        stockValueMinor: stock.toString(),
        ledgerBalanceMinor: ledger === null ? null : ledger.toString(),
        differenceMinor: ledger === null ? null : (stock - ledger).toString(),
        inTransitValueMinor: onTheWay.toString(),
        inTransitLedgerMinor: (transitLedger ?? 0n).toString(),
        inSync,
      };
    });
  }
}
