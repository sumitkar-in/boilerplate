import { Injectable } from '@nestjs/common';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ApprovalCentreService } from './approval-centre.service';
import { BooksService } from './books.service';
import { branchCondition } from './branch-scope';
import { monthsOf, previousPeriod } from './domain/dashboard';
import type { DashboardQueryDto } from './dto/dashboard.dto';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { PartyBalancesService } from './party-balances.service';
import { ReportsService } from './reports.service';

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
    return {
      from,
      to,
      ...current,
      previous,
      months,
      receivables,
      payables,
      cashMinor: cash,
      bankMinor: bank,
      pendingApprovals: waiting.length,
    };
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
