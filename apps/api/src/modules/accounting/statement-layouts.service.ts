import { ReportRangeError } from './domain/reports';
import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte, notInArray, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { branchCondition } from './branch-scope';
import { CashFlowService } from './cash-flow.service';
import {
  buildDirectCashFlow,
  classOf,
  type FlowGroup,
} from './domain/cash-flow';
import { TooManyColumnsError, yearEarlier } from './domain/period-columns';
import {
  reportColumns,
  ReportColumnsError,
  type ReportColumn,
} from './domain/report-columns';
import { scheduleEntries } from './domain/schedule';
import {
  mergeColumns,
  sumRows,
  type ColumnEntry,
  type StatementRow,
} from './domain/statement-rows';
import { buildBalanceSheet } from './domain/statements';
import type {
  BalanceSheetScheduleQueryDto,
  CashFlowStatementQueryDto,
} from './dto/report-query.dto';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { ReportsService } from './reports.service';
import { ACCOUNTING_STATEMENT_LIMITS } from './statement-limits';

const SECTIONS = ['operating', 'investing', 'financing'] as const;
const wire = (rows: StatementRow[]) =>
  rows.map(({ amounts, ...r }) => ({
    ...r,
    ...(amounts && { amountsMinor: amounts.map(String) }),
  }));

/** The balance sheet by schedule line, and the cash flow by either method with a column a period. */
@Injectable()
export class StatementLayoutsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly reports: ReportsService,
    private readonly cashFlow: CashFlowService,
  ) {}

  async balanceSheet(tenant: TenantContext, q: BalanceSheetScheduleQueryDto) {
    if (q.compare && !q.asOf)
      throw new BadRequestException('A comparison needs an as-of date');
    const dates = q.compare ? [q.asOf, yearEarlier(q.asOf!)] : [q.asOf];
    const settings = await this.settings(tenant);
    const groups = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acGroup),
    );
    const scheduleOf = new Map(groups.map((g) => [g.id, g.schedule]));
    const sheets: ReturnType<typeof buildBalanceSheet>[] = [];
    for (const to of dates) {
      const data = await this.reports.statementData(tenant, {
        to,
        branchId: q.branchId,
        ownSide: true,
      });
      sheets.push(buildBalanceSheet(data.groups, data.ledgers));
    }
    const rows: StatementRow[] = [];
    for (const section of ['assets', 'liabilities', 'equity'] as const) {
      const lines = mergeColumns(
        sheets.map((b) =>
          scheduleEntries(section, b[section].nodes, scheduleOf),
        ),
        section,
      );
      if (section === 'equity')
        lines.push({
          kind: 'line',
          key: 'profitToDate',
          amounts: sheets.map((b) => b.profitToDate),
        });
      rows.push({ kind: 'heading', key: section }, ...lines);
      rows.push({
        kind: 'total',
        key: section,
        amounts: sumRows(lines, sheets.length),
      });
    }
    rows.push({
      kind: 'total',
      key: 'liabilitiesAndEquity',
      amounts: sheets.map((b) => b.liabilitiesAndEquity),
    });
    return {
      currency: settings?.baseCurrency ?? null,
      columns: dates.map((to, i) => ({
        from: null as string | null,
        to: to ?? null,
        previous: i > 0,
      })),
      rows: wire(rows),
      balanced: sheets.every((b) => b.balanced),
    };
  }

  async cashFlowStatement(tenant: TenantContext, q: CashFlowStatementQueryDto) {
    const settings = await this.settings(tenant);
    const columns = this.columns(q, settings?.fiscalYearStartMonth ?? 1);
    const direct = q.method === 'direct';
    const entries: ColumnEntry[][] = [];
    const nonCash: Record<string, bigint[]> = {
      operating: [],
      investing: [],
      financing: [],
    };
    const cash = {
      opening: [] as bigint[],
      change: [] as bigint[],
      closing: [] as bigint[],
    };
    let balanced = true;
    for (const c of columns) {
      const range = { from: c.from, to: c.to, branchId: q.branchId };
      const flow = await this.cashFlow.report(tenant, range);
      cash.opening.push(BigInt(flow.openingCashMinor));
      cash.change.push(BigInt(flow.netChangeMinor));
      cash.closing.push(BigInt(flow.closingCashMinor));
      balanced &&= flow.balanced;
      if (!direct) {
        entries.push(this.indirect(flow));
        continue;
      }
      const d = await this.direct(tenant, range);
      // Both methods must explain the same change in cash.
      balanced &&= d.net === BigInt(flow.netChangeMinor);
      entries.push(
        d.lines.flatMap((l) => [
          ...(l.receipts
            ? [
                {
                  section: l.section,
                  id: `in:${l.groupId}`,
                  key: 'receipts',
                  name: l.name,
                  amount: l.receipts,
                },
              ]
            : []),
          ...(l.payments
            ? [
                {
                  section: l.section,
                  id: `out:${l.groupId}`,
                  key: 'payments',
                  name: l.name,
                  amount: -l.payments,
                },
              ]
            : []),
        ]),
      );
      for (const section of SECTIONS) {
        const own = d.lines.filter((l) => l.section === section);
        const moved = own.reduce((s, l) => s + l.receipts - l.payments, 0n);
        nonCash[section].push(BigInt(flow[section].totalMinor) - moved);
      }
    }
    const rows: StatementRow[] = [];
    for (const section of SECTIONS) {
      const lines = mergeColumns(entries, section);
      rows.push({ kind: 'heading', key: section }, ...lines);
      rows.push({
        kind: 'total',
        key: section,
        amounts: sumRows(lines, columns.length),
      });
      // What the indirect method shows in this section that moved no money: sales on credit, depreciation.
      if (direct)
        rows.push({ kind: 'memo', key: 'nonCash', amounts: nonCash[section] });
    }
    rows.push(
      { kind: 'line', key: 'openingCash', amounts: cash.opening },
      { kind: 'line', key: 'netChange', amounts: cash.change },
      { kind: 'total', key: 'closingCash', amounts: cash.closing },
    );
    return {
      currency: settings?.baseCurrency ?? null,
      columns: columns.map((c) => ({
        from: c.from ?? null,
        to: c.to ?? null,
        previous: c.previous,
      })),
      rows: wire(rows),
      balanced,
    };
  }

  private indirect(
    flow: Awaited<ReturnType<CashFlowService['report']>>,
  ): ColumnEntry[] {
    return [
      {
        section: 'operating',
        id: 'profit',
        key: 'profit',
        amount: BigInt(flow.profitMinor),
      },
      ...SECTIONS.flatMap((section) =>
        flow[section].lines.map((l) => ({
          section,
          id: l.id,
          name: `${l.code} ${l.name}`,
          amount: BigInt(l.amountMinor),
        })),
      ),
    ];
  }

  private async direct(
    tenant: TenantContext,
    q: { from?: string; to?: string; branchId?: string },
  ) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const groups = (await db.select().from(acGroup)) as FlowGroup[];
      const byId = new Map(groups.map((g) => [g.id, g]));
      const cashGroups = groups
        .filter((g) => classOf(g.id, byId) === 'cash')
        .map((g) => g.id);
      if (!cashGroups.length) return buildDirectCashFlow(groups, []);
      const touchedCash = db
        .select({ id: acVoucherLine.voucherId })
        .from(acVoucherLine)
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(inArray(acLedger.groupId, cashGroups));
      const rows = await db
        .select({
          groupId: acLedger.groupId,
          receipts: sql<string>`coalesce(sum(${acVoucherLine.creditMinor}), 0)::text`,
          payments: sql<string>`coalesce(sum(${acVoucherLine.debitMinor}), 0)::text`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(
          and(
            inArray(acVoucher.id, touchedCash),
            notInArray(acLedger.groupId, cashGroups),
            sql`NOT ${acVoucher.isClosing}`,
            branchCondition(acVoucher.branchId, q.branchId, scope),
            q.from ? gte(acVoucher.voucherDate, q.from) : undefined,
            q.to ? lte(acVoucher.voucherDate, q.to) : undefined,
          ),
        )
        .groupBy(acLedger.groupId);
      return buildDirectCashFlow(
        groups,
        rows.map((r) => ({
          groupId: r.groupId,
          receipts: BigInt(r.receipts),
          payments: BigInt(r.payments),
        })),
      );
    });
  }

  private columns(
    q: CashFlowStatementQueryDto,
    fiscalStart: number,
  ): ReportColumn[] {
    try {
      return reportColumns(
        q,
        fiscalStart,
        ACCOUNTING_STATEMENT_LIMITS.maxColumns,
      );
    } catch (e) {
      if (
        e instanceof ReportRangeError ||
        e instanceof ReportColumnsError ||
        e instanceof TooManyColumnsError
      )
        throw new BadRequestException(e.message);
      throw e;
    }
  }

  private async settings(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acSettings),
    );
    return row;
  }
}
