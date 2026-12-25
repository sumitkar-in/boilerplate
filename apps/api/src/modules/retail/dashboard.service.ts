import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import {
  reportConfig,
  type ReportConfig,
} from '../../core/config/report.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import { hasPermission } from '../../core/rbac/permissions';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService } from '../accounting';
import { StockService } from '../inventory';
import { inBranches } from './branch';
import {
  retailBill,
  retailBillLine,
  retailPurchase,
  retailReturn,
} from './entities/retail';
import { ReportTablesService } from './report-tables.service';

const sum = (column: AnyPgColumn, only?: SQL) =>
  only
    ? sql<string>`coalesce(sum(${column}) filter (where ${only}), 0)::text`
    : sql<string>`coalesce(sum(${column}), 0)::text`;

type Branch = { today: bigint; month: bigint };

/** The home page's retail figures, added up in the database from document totals. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly accounting: AccountingSettingsService,
    private readonly stock: StockService,
    private readonly tables: ReportTablesService,
    @Inject(reportConfig.KEY) private readonly limits: ReportConfig,
  ) {}

  async overview(tenant: TenantContext, date: string) {
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException('Set the base currency first');
    const scope = await this.access.scope(tenant);
    const names = await this.tables.branchNames(tenant);
    const from = `${date.slice(0, 7)}-01`;
    const mine = inBranches(retailBill.branchId, scope);
    const within = (column: AnyPgColumn) => [
      gte(column, from),
      lte(column, date),
    ];
    const buys = hasPermission(tenant.permissions, 'retail:purchases:read');

    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const sold = await db
        .select({
          branchId: retailBill.branchId,
          bills: count(),
          month: sum(retailBill.totalMinor),
          today: sum(retailBill.totalMinor, eq(retailBill.billDate, date)),
        })
        .from(retailBill)
        .where(and(...within(retailBill.billDate), ...mine))
        .groupBy(retailBill.branchId);
      // A bill taken back whole counts against the day it came back.
      const whole = await db
        .select({
          branchId: retailBill.branchId,
          month: sum(retailBill.totalMinor),
          today: sum(retailBill.totalMinor, eq(retailBill.returnedOn, date)),
        })
        .from(retailBill)
        .where(and(...within(retailBill.returnedOn), ...mine))
        .groupBy(retailBill.branchId);
      const items = await db
        .select({
          branchId: retailBill.branchId,
          month: sum(retailReturn.totalMinor),
          today: sum(
            retailReturn.totalMinor,
            eq(retailReturn.returnDate, date),
          ),
        })
        .from(retailReturn)
        .innerJoin(retailBill, eq(retailBill.id, retailReturn.sourceId))
        .where(
          and(
            eq(retailReturn.kind, 'sale'),
            ...within(retailReturn.returnDate),
            ...mine,
          ),
        )
        .groupBy(retailBill.branchId);
      let purchases: bigint | null = null;
      if (buys) {
        const theirs = inBranches(retailPurchase.branchId, scope);
        const [bought] = await db
          .select({ total: sum(retailPurchase.totalMinor) })
          .from(retailPurchase)
          .where(and(...within(retailPurchase.purchaseDate), ...theirs));
        const [back] = await db
          .select({ total: sum(retailReturn.totalMinor) })
          .from(retailReturn)
          .innerJoin(
            retailPurchase,
            eq(retailPurchase.id, retailReturn.sourceId),
          )
          .where(
            and(
              eq(retailReturn.kind, 'purchase'),
              ...within(retailReturn.returnDate),
              ...theirs,
            ),
          );
        purchases = BigInt(bought.total) - BigInt(back.total);
      }
      const value = sql<string>`coalesce(sum(${retailBillLine.amountMinor}), 0)::text`;
      const top = await db
        .select({ itemId: retailBillLine.itemId, value })
        .from(retailBillLine)
        .innerJoin(retailBill, eq(retailBill.id, retailBillLine.billId))
        .where(
          and(
            eq(retailBill.status, 'posted'),
            ...within(retailBill.billDate),
            ...mine,
          ),
        )
        .groupBy(retailBillLine.itemId)
        .orderBy(desc(sql`sum(${retailBillLine.amountMinor})`))
        .limit(this.limits.topProducts);
      const facts = await this.stock.itemFacts(
        db,
        top.map((r) => r.itemId),
      );
      return { sold, taken: [...whole, ...items], purchases, top, facts };
    });

    const branches = new Map<string, Branch>();
    const add = (id: string | null, today: bigint, month: bigint) => {
      const row = branches.get(id ?? '') ?? { today: 0n, month: 0n };
      branches.set(id ?? '', {
        today: row.today + today,
        month: row.month + month,
      });
    };
    for (const r of found.sold)
      add(r.branchId, BigInt(r.today), BigInt(r.month));
    for (const r of found.taken)
      add(r.branchId, -BigInt(r.today), -BigInt(r.month));
    const total = (pick: (b: Branch) => bigint) =>
      [...branches.values()].reduce((s, b) => s + pick(b), 0n).toString();
    return {
      currency: baseCurrency,
      todayMinor: total((b) => b.today),
      monthMinor: total((b) => b.month),
      monthBills: found.sold.reduce((s, r) => s + Number(r.bills), 0),
      monthPurchasesMinor: found.purchases?.toString() ?? null,
      branches: [...branches].map(([id, b]) => ({
        id,
        name: names.get(id) ?? '-',
        monthMinor: b.month.toString(),
      })),
      top: found.top.map((r) => ({
        itemId: r.itemId,
        name: found.facts.get(r.itemId)?.name ?? '',
        valueMinor: r.value,
      })),
    };
  }
}
