import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
import { insightsConfig } from '../../core/config/insights.config';
import type { InsightsConfig } from '../../core/config/insights.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, type BranchScope } from '../../core/org';
import { hasPermission } from '../../core/rbac/permissions';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UsersService } from '../../core/users/users.service';
import { StockService } from '../inventory';
import { inBranches } from './branch';
import {
  advise,
  heavyReturners,
  unusualBills,
  weeklyUnits,
} from './domain/insights';
import { showQty } from './domain/retail';
import type { DemandQueryDto, UnusualQueryDto } from './dto/insights.dto';
import { retailBill, retailReturn } from './entities/retail';
import { ReportFactsService } from './report-facts.service';

const DAY_MS = 86_400_000;
const qty = (scaled: bigint) =>
  (scaled < 0n ? -1 : 1) * Number(showQty(scaled < 0n ? -scaled : scaled));

/** Demand, reorder and unusual-bill views worked out from the shop's own records. Nothing is changed. */
@Injectable()
export class InsightsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly facts: ReportFactsService,
    private readonly stock: StockService,
    private readonly users: UsersService,
    @Inject(insightsConfig.KEY) private readonly config: InsightsConfig,
  ) {}

  /** A chosen branch narrows what the reader may see; it never widens it. */
  private async scope(
    tenant: TenantContext,
    branchId?: string,
  ): Promise<BranchScope> {
    const allowed = await this.access.scope(tenant);
    if (!branchId) return allowed;
    return allowed === null || allowed.includes(branchId) ? [branchId] : [];
  }

  /** Items that sold or are in stock, those to reorder first. */
  async demand(tenant: TenantContext, q: DemandQueryDto, today: string) {
    const scope = await this.scope(tenant, q.branchId);
    const { historyWeeks, coverDays, leadDays } = this.config;
    const from = new Date(Date.parse(today) - (historyWeeks * 7 - 1) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const lines = await this.facts.sales(db, scope, from, today);
      const sold = new Map<string, Array<{ date: string; units: number }>>();
      for (const l of lines) {
        const list = sold.get(l.itemId) ?? [];
        list.push({ date: l.date, units: qty(l.quantity) });
        sold.set(l.itemId, list);
      }
      const stocked = await this.stock.onHandTotals(db, scope);
      const rows = stocked
        .map((item) => ({
          itemId: item.itemId,
          item: `${item.sku} ${item.name}`,
          onHand: item.onHand,
          ...advise(
            weeklyUnits(sold.get(item.itemId) ?? [], today, historyWeeks),
            Number(item.onHand),
            item.reorderLevel === null ? null : Number(item.reorderLevel),
            { coverDays, leadDays },
          ),
        }))
        .filter(
          (r) => r.perWeek > 0 || Number(r.onHand) > 0 || r.suggestedOrder,
        )
        .sort(
          (a, b) =>
            b.suggestedOrder - a.suggestedOrder ||
            b.perWeek - a.perWeek ||
            a.item.localeCompare(b.item),
        );
      const offset = q.offset ?? 0;
      return {
        rows: rows.slice(offset, offset + (q.limit ?? 20)),
        total: rows.length,
        limit: q.limit ?? 20,
        offset,
        historyWeeks,
        coverDays,
        leadDays,
      };
    });
  }

  /** Bills and cashiers worth a second look. For those who approve. */
  async unusual(tenant: TenantContext, q: UnusualQueryDto) {
    if (!hasPermission(tenant.permissions, 'retail:bills:approve'))
      throw new ForbiddenException('This view needs retail:bills:approve');
    const scope = await this.scope(tenant, q.branchId);
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const mine = inBranches(retailBill.branchId, scope);
      const bills = await db
        .select({
          id: retailBill.id,
          number: retailBill.number,
          date: retailBill.billDate,
          partyId: retailBill.partyId,
          totalMinor: retailBill.totalMinor,
          discountMinor: retailBill.billDiscountMinor,
          cashierId: retailBill.createdBy,
          returnedOn: retailBill.returnedOn,
          returnedBy: retailBill.returnedBy,
          currency: retailBill.currency,
        })
        .from(retailBill)
        .where(
          and(
            gte(retailBill.billDate, q.from),
            lte(retailBill.billDate, q.to),
            ...mine,
          ),
        );
      const returns = await db
        .select({
          cashierId: retailReturn.createdBy,
          totalMinor: retailReturn.totalMinor,
        })
        .from(retailReturn)
        .innerJoin(retailBill, eq(retailBill.id, retailReturn.sourceId))
        .where(
          and(
            eq(retailReturn.kind, 'sale'),
            gte(retailReturn.returnDate, q.from),
            lte(retailReturn.returnDate, q.to),
            ...mine,
          ),
        );
      return { bills, returns };
    });

    const add = (
      map: Map<string, bigint>,
      key: string | null,
      amount: bigint,
    ) => key && map.set(key, (map.get(key) ?? 0n) + amount);
    const sold = new Map<string, bigint>();
    const back = new Map<string, bigint>();
    for (const b of found.bills) {
      add(sold, b.cashierId, b.totalMinor);
      if (b.returnedOn) add(back, b.returnedBy, b.totalMinor);
    }
    for (const r of found.returns) add(back, r.cashierId, r.totalMinor);
    const cashiers = await Promise.all(
      heavyReturners(sold, back, this.config.returnPercent).map(async (c) => ({
        ...c,
        cashier: (await this.users.findById(c.cashierId))?.email ?? '-',
      })),
    );
    return {
      currency: found.bills[0]?.currency ?? null,
      bills: unusualBills(found.bills, this.config),
      cashiers,
    };
  }
}
