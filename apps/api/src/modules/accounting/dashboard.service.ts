import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ApprovalCentreService } from './approval-centre.service';
import { BooksService } from './books.service';
import { BranchReportsService } from './branch-reports.service';
import { branchCondition } from './branch-scope';
import { monthsOf, previousPeriod } from './domain/dashboard';
import type { DashboardQueryDto } from './dto/dashboard.dto';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { PartyBalancesService } from './party-balances.service';
import { ReportsService } from './reports.service';
import { StatementColumnsService } from './statement-columns.service';

/**
 * Headline figures, each taken from the service behind its own page, so a figure and the page it opens can never
 * disagree.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly reports: ReportsService,
    private readonly books: BooksService,
    private readonly balances: PartyBalancesService,
    private readonly approvals: ApprovalCentreService,
    private readonly statements: StatementColumnsService,
    private readonly byBranch: BranchReportsService,
  ) {}

  async figures(tenant: TenantContext, q: DashboardQueryDto) {
    const { from, to, branchId } = q;
    const period = async (range: { from: string; to: string }) => {
      const p = await this.reports.profitLoss(tenant, { ...range, branchId });
      return {
        currency: p.currency,
        incomeMinor: p.income.totalMinor,
        expenseMinor: p.expense.totalMinor,
        profitMinor: p.profitMinor,
      };
    };
    const current = await period({ from, to });
    const whole = await this.reports.profitLoss(tenant, { from, to, branchId });
    const top = (nodes: Array<Record<string, unknown>>) =>
      nodes.map((n) => ({
        name: n.name as string,
        amountMinor: n.amountMinor as string,
      }));
    const sections = await this.statements.profitLoss(tenant, {
      from,
      to,
      branchId,
    });
    const previous = await period(previousPeriod(from, to));
    const months: Array<{ month: string } & typeof current> = [];
    for (const m of monthsOf(from, to))
      months.push({ month: m.month, ...(await period(m)) });
    const side = async (of: 'receivable' | 'payable') => {
      const page = await this.balances.parties(tenant, of, {
        asOf: to,
        branchId,
        limit: 1,
      });
      return {
        balanceMinor: page.totals.balance,
        overdueMinor: page.totals.overdue,
      };
    };
    const [receivables, payables, cash, bank, waiting] = await Promise.all([
      side('receivable'),
      side('payable'),
      this.money(tenant, 'cash', to, branchId),
      this.money(tenant, 'bank', to, branchId),
      this.approvals.pending(tenant),
    ]);
    // One branch chosen leaves nothing to compare.
    const split = branchId
      ? null
      : await this.byBranch.profitLoss(tenant, { from, to });
    return {
      from,
      to,
      ...current,
      grossProfitMinor: sections.grossProfitMinor[0] ?? '0',
      groups: {
        income: top(whole.income.groups),
        expense: top(whole.expense.groups),
      },
      branches: (split?.branches ?? []).map((b) => ({
        name: b.name,
        profitMinor: split!.profit.byBranch[b.key],
      })),
      collectionsMinor: await this.collections(tenant, from, to, branchId),
      previous,
      months,
      receivables,
      payables,
      cashMinor: cash,
      bankMinor: bank,
      pendingApprovals: waiting.length,
    };
  }

  /** Money that came into cash and bank through receipt vouchers in the period. */
  private async collections(
    tenant: TenantContext,
    from: string,
    to: string,
    branchId?: string,
  ) {
    const scope = await this.access.scope(tenant);
    const books = await Promise.all([
      this.books.ledgers(tenant, 'cash'),
      this.books.ledgers(tenant, 'bank'),
    ]);
    const ids = books.flatMap((b) => b.rows.map((r: { id: string }) => r.id));
    if (!ids.length) return '0';
    const [sum] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          total: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)::text`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acVoucherType, eq(acVoucherType.id, acVoucher.voucherTypeId))
        .where(
          and(
            eq(acVoucherType.kind, 'receipt'),
            inArray(acVoucherLine.ledgerId, ids),
            gte(acVoucher.voucherDate, from),
            lte(acVoucher.voucherDate, to),
            branchCondition(acVoucher.branchId, branchId, scope),
          ),
        ),
    );
    return sum.total;
  }

  private async money(
    tenant: TenantContext,
    kind: 'cash' | 'bank',
    to: string,
    branchId?: string,
  ) {
    const scope = await this.access.scope(tenant);
    const { rows } = await this.books.ledgers(tenant, kind);
    if (!rows.length) return '0';
    const [sum] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          total: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)::text`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .where(
          and(
            inArray(
              acVoucherLine.ledgerId,
              rows.map((r: { id: string }) => r.id),
            ),
            lte(acVoucher.voucherDate, to),
            branchCondition(acVoucher.branchId, branchId, scope),
          ),
        ),
    );
    return sum.total;
  }
}
