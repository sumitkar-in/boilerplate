import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import {
  BranchAccessService,
  BranchesService,
  inScope,
  LegalEntitiesService,
  MAIN_ENTITY,
  type BranchScope,
} from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  UNASSIGNED,
  balanceSheetByBranch,
  cellsOnTheirOwnSide,
  profitLossByBranch,
  trialBalanceByBranch,
  type ColumnRow,
  type LedgerNet,
} from './domain/branch-columns';
import { ReportRangeError, assertRange } from './domain/reports';
import { scopeCondition } from './branch-scope';
import type { ByBranchQueryDto } from './dto/report-query.dto';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { twoSidedLedgers } from './two-sided.query';

/** The largest page the branch list is read in; a tenant's branches are read whole to make the columns. */
const BRANCH_PAGE = 500;

const wire = (r: ColumnRow, columns: readonly string[]) => ({
  ledgerId: r.ledgerId,
  code: r.code,
  name: r.name,
  byBranch: Object.fromEntries(
    columns.map((k) => [k, r.byBranch[k].toString()]),
  ),
  totalMinor: r.total.toString(),
});
const totalsWire = (
  t: { byBranch: Record<string, bigint>; total: bigint },
  columns: readonly string[],
) => ({
  byBranch: Object.fromEntries(
    columns.map((k) => [k, t.byBranch[k].toString()]),
  ),
  totalMinor: t.total.toString(),
});

/**
 * Profit and loss, and the trial balance, with one column per branch, one for vouchers without a branch, and the
 * consolidated total. One grouped query, not one query per branch. Each row's columns add up to its total.
 */
@Injectable()
export class BranchReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly branches: BranchesService,
    private readonly access: BranchAccessService,
    private readonly companies: LegalEntitiesService,
  ) {}

  private async data(
    tenant: TenantContext,
    q: ByBranchQueryDto,
    withClosing = false,
  ) {
    try {
      assertRange(q.from, q.to);
    } catch (e) {
      if (e instanceof ReportRangeError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const scope = await this.access.scope(tenant);
    // A user limited to some branches sees only those columns: no unassigned column, and the consolidated total is
    // the sum of their branches.
    const list = (
      (
        await this.branches.findAll(tenant, {
          limit: BRANCH_PAGE,
          offset: 0,
          sortBy: 'code',
        })
      ).rows as Array<{ id: string; code: string; name: string }>
    ).filter((b) => inScope(scope, b.id));
    const columns = [
      ...list.map((b) => b.id),
      ...(scope === null ? [UNASSIGNED] : []),
    ];
    const where: SQL[] = [];
    const limited = scopeCondition(acVoucher.branchId, scope);
    if (limited) where.push(limited);
    if (q.from) where.push(gte(acVoucher.voucherDate, q.from));
    if (q.to) where.push(lte(acVoucher.voucherDate, q.to));
    // Year-end closing journals stay out of the branch profit and loss, as in the main one.
    if (!withClosing) where.push(sql`NOT ${acVoucher.isClosing}`);
    const raw = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [s] = await db
        .select({ c: acSettings.baseCurrency })
        .from(acSettings);
      const rows = await db
        .select({
          ledgerId: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          nature: acLedger.nature,
          branchId: acVoucher.branchId,
          net: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(where.length ? and(...where) : undefined)
        .groupBy(acLedger.id, acVoucher.branchId);
      return { currency: s?.c ?? null, rows };
    });
    const cells: LedgerNet[] = raw.rows.map(({ branchId, ...r }) => ({
      ...r,
      branchKey: branchId ?? UNASSIGNED,
      net: BigInt(r.net),
    }));
    if (q.by === 'company')
      return this.byCompany(tenant, q, raw.currency, cells, list, scope);
    return {
      currency: raw.currency,
      from: q.from ?? null,
      to: q.to ?? null,
      columns,
      branches: [
        ...list.map((b) => ({ key: b.id, code: b.code, name: b.name })),
        ...(scope === null
          ? [{ key: UNASSIGNED, code: UNASSIGNED, name: UNASSIGNED }]
          : []),
      ],
      cells,
    };
  }

  /** The same figures with one column per company; what has no branch is the main company's. */
  private async byCompany(
    tenant: TenantContext,
    q: ByBranchQueryDto,
    currency: string | null,
    cells: LedgerNet[],
    list: Array<{ id: string }>,
    scope: BranchScope,
  ) {
    const [entities, of] = await Promise.all([
      this.companies.all(tenant),
      this.tenantDb.withTenantDb(tenant, (db) => this.companies.byBranch(db)),
    ]);
    const key = (branch: string) => of.get(branch) ?? MAIN_ENTITY;
    // A limited user sees a company only through the branches they may see.
    const seen = scope === null ? null : new Set(list.map((b) => key(b.id)));
    const branches = [
      { key: MAIN_ENTITY, code: MAIN_ENTITY, name: MAIN_ENTITY },
      ...entities.map((e) => ({ key: e.id, code: e.code, name: e.name })),
    ].filter((c) => !seen || seen.has(c.key));
    return {
      currency,
      from: q.from ?? null,
      to: q.to ?? null,
      columns: branches.map((c) => c.key),
      branches,
      cells: cells.map((c) => ({ ...c, branchKey: key(c.branchKey) })),
    };
  }

  async profitLoss(tenant: TenantContext, q: ByBranchQueryDto) {
    const d = await this.data(tenant, q);
    const p = profitLossByBranch(d.cells, d.columns);
    return {
      currency: d.currency,
      from: d.from,
      to: d.to,
      branches: d.branches,
      income: p.income.map((r) => wire(r, d.columns)),
      incomeTotals: totalsWire(p.incomeTotals, d.columns),
      expense: p.expense.map((r) => wire(r, d.columns)),
      expenseTotals: totalsWire(p.expenseTotals, d.columns),
      profit: totalsWire(p.profit, d.columns),
    };
  }

  /** A balance sheet counts everything up to the date, closing journals included. */
  async balanceSheet(tenant: TenantContext, q: ByBranchQueryDto) {
    const d = await this.data(tenant, { to: q.to }, true);
    const kinds = await this.tenantDb.withTenantDb(tenant, twoSidedLedgers);
    const b = balanceSheetByBranch(
      cellsOnTheirOwnSide(d.cells, kinds),
      d.columns,
    );
    return {
      currency: d.currency,
      to: d.to,
      branches: d.branches,
      assets: b.assets.map((r) => wire(r, d.columns)),
      assetTotals: totalsWire(b.assetTotals, d.columns),
      liabilities: b.liabilities.map((r) => wire(r, d.columns)),
      liabilityTotals: totalsWire(b.liabilityTotals, d.columns),
      equity: b.equity.map((r) => wire(r, d.columns)),
      equityTotals: totalsWire(b.equityTotals, d.columns),
      profit: totalsWire(b.profit, d.columns),
      balanced: b.balanced,
    };
  }

  async trialBalance(tenant: TenantContext, q: ByBranchQueryDto) {
    const d = await this.data(tenant, q);
    const t = trialBalanceByBranch(d.cells, d.columns);
    return {
      currency: d.currency,
      from: d.from,
      to: d.to,
      branches: d.branches,
      rows: t.rows.map((r) => wire(r, d.columns)),
      totals: totalsWire(t.totals, d.columns),
      balanced: t.balanced,
    };
  }
}
