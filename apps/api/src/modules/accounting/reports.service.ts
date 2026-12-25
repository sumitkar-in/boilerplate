import { BranchAccessService } from '../../core/org';
import { branchCondition } from './branch-scope';
import { BadRequestException, Injectable } from '@nestjs/common';
import type { AccountNature } from '@boilerplate/contracts';
import { and, asc, count, eq, gte, lte, lt, sql, type SQL } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ReportRangeError,
  assertRange,
  signed,
  sumTrialBalance,
  toBalance,
  trialBalanceRow,
} from './domain/reports';
import {
  buildBalanceSheet,
  buildProfitLoss,
  type StmtGroup,
  type StmtLedger,
  type StmtNode,
  type StmtSection,
} from './domain/statements';
import type {
  BalanceSheetQueryDto,
  DayBookQueryDto,
  LedgerReportQueryDto,
  TrialBalanceQueryDto,
  ProfitLossQueryDto,
} from './dto/report-query.dto';
import { byGroupOrder } from './domain/group-tree';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acVoucherType } from './entities/voucher-type';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';
import { lineSource } from './line-source';

const big = (v: unknown): bigint =>
  typeof v === 'bigint' || typeof v === 'number' || typeof v === 'string'
    ? BigInt(v)
    : 0n;
const str = (v: bigint): string => v.toString();
/** A signed balance on the wire: amount as a string of minor units plus the side it sits on. */
const balance = (v: bigint) => {
  const b = toBalance(v);
  return { minor: str(b.minor), side: b.side };
};

function range(q: { from?: string; to?: string }) {
  try {
    assertRange(q.from, q.to);
  } catch (e) {
    if (e instanceof ReportRangeError) throw new BadRequestException(e.message);
    throw e;
  }
}

/** Read-only reports over posted vouchers. Balances are always computed from lines, never stored. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  /** The books' currency; null before one is set (then there are no vouchers to report). */
  private async currency(tenant: TenantContext): Promise<string | null> {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ c: acSettings.baseCurrency }).from(acSettings),
    );
    return row?.c ?? null;
  }

  /** Vouchers in date order, with the type and the range total. */
  async dayBook(tenant: TenantContext, q: DayBookQueryDto) {
    const scope = await this.access.scope(tenant);
    range(q);
    const where: SQL[] = [];
    if (q.from) where.push(gte(acVoucher.voucherDate, q.from));
    if (q.to) where.push(lte(acVoucher.voucherDate, q.to));
    if (q.voucherTypeId)
      where.push(eq(acVoucher.voucherTypeId, q.voucherTypeId));
    const inBranch = branchCondition(acVoucher.branchId, q.branchId, scope);
    if (inBranch) where.push(inBranch);
    const cond = where.length ? and(...where) : undefined;
    const limit = q.limit ?? 100;
    const offset = q.offset ?? 0;
    const currency = await this.currency(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({
          id: acVoucher.id,
          number: acVoucher.number,
          voucherDate: acVoucher.voucherDate,
          voucherTypeId: acVoucher.voucherTypeId,
          voucherTypeCode: acVoucherType.code,
          voucherTypeName: acVoucherType.name,
          narration: acVoucher.narration,
          currency: acVoucher.currency,
          totalMinor: acVoucher.totalMinor,
          reversalOfId: acVoucher.reversalOfId,
          sourceType: acVoucher.sourceType,
          sourceId: acVoucher.sourceId,
          branchId: acVoucher.branchId,
        })
        .from(acVoucher)
        .innerJoin(acVoucherType, eq(acVoucherType.id, acVoucher.voucherTypeId))
        .where(cond)
        .orderBy(
          asc(acVoucher.voucherDate),
          asc(acVoucher.createdAt),
          asc(acVoucher.id),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({
          total: count(),
          sum: sql<string>`coalesce(sum(${acVoucher.totalMinor}), 0)`,
        })
        .from(acVoucher)
        .where(cond);
      return {
        currency,
        from: q.from ?? null,
        to: q.to ?? null,
        rows: rows.map((r) => ({ ...r, totalMinor: str(r.totalMinor) })),
        total: Number(agg.total),
        limit,
        offset,
        // Sum of the voucher totals in the whole range, not only this page.
        rangeTotalMinor: str(big(agg.sum)),
      };
    });
  }

  /** One ledger: opening balance, each line with a running balance, period totals and closing balance. */
  async ledger(tenant: TenantContext, q: LedgerReportQueryDto) {
    const scope = await this.access.scope(tenant);
    range(q);
    const limit = q.limit ?? 100;
    const offset = q.offset ?? 0;
    const currency = await this.currency(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [ledger] = await db
        .select({
          id: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          nature: acLedger.nature,
          isContra: acLedger.isContra,
          groupName: acGroup.name,
        })
        .from(acLedger)
        .innerJoin(acGroup, eq(acGroup.id, acLedger.groupId))
        .where(eq(acLedger.id, q.ledgerId));
      assertFound(ledger, 'Ledger');

      const src = await lineSource(db, q.costCentreId);
      const mine = eq(src.ledgerId, q.ledgerId);
      const net = sql`${src.debitMinor} - ${src.creditMinor}`;
      let opening = 0n;
      if (q.from) {
        const [o] = await db
          .select({ v: sql<string>`coalesce(sum(${net}), 0)` })
          .from(src)
          .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
          .where(
            and(
              mine,
              lt(acVoucher.voucherDate, q.from),
              branchCondition(acVoucher.branchId, q.branchId, scope),
            ),
          );
        opening = big(o.v);
      }
      const inRange: SQL[] = [mine];
      const inBranch = branchCondition(acVoucher.branchId, q.branchId, scope);
      if (inBranch) inRange.push(inBranch);
      if (q.from) inRange.push(gte(acVoucher.voucherDate, q.from));
      if (q.to) inRange.push(lte(acVoucher.voucherDate, q.to));
      const cond = and(...inRange);

      // The window runs over the whole filtered range before LIMIT, so a later page keeps a correct running balance.
      const lines = await db
        .select({
          voucherId: acVoucher.id,
          lineNo: src.lineNo,
          number: acVoucher.number,
          voucherDate: acVoucher.voucherDate,
          narration: acVoucher.narration,
          lineNarration: src.narration,
          debitMinor: src.debitMinor,
          creditMinor: src.creditMinor,
          running: sql<string>`${opening}::numeric + sum(${net}) over (order by ${acVoucher.voucherDate}, ${acVoucher.createdAt}, ${acVoucher.id}, ${src.lineNo} rows between unbounded preceding and current row)`,
        })
        .from(src)
        .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
        .where(cond)
        .orderBy(
          asc(acVoucher.voucherDate),
          asc(acVoucher.createdAt),
          asc(acVoucher.id),
          asc(src.lineNo),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({
          total: count(),
          debit: sql<string>`coalesce(sum(${src.debitMinor}), 0)`,
          credit: sql<string>`coalesce(sum(${src.creditMinor}), 0)`,
        })
        .from(src)
        .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
        .where(cond);
      const debit = big(agg.debit);
      const credit = big(agg.credit);
      return {
        currency,
        ledger,
        from: q.from ?? null,
        to: q.to ?? null,
        opening: balance(opening),
        periodDebitMinor: str(debit),
        periodCreditMinor: str(credit),
        closing: balance(opening + signed(debit, credit)),
        rows: lines.map((l) => ({
          voucherId: l.voucherId,
          lineNo: l.lineNo,
          number: l.number,
          voucherDate: l.voucherDate,
          narration: l.lineNarration || l.narration,
          debitMinor: str(l.debitMinor),
          creditMinor: str(l.creditMinor),
          balance: balance(big(l.running)),
        })),
        total: Number(agg.total),
        limit,
        offset,
      };
    });
  }

  /** Every ledger with movement or a balance: opening, period debit and credit, closing. Σ debit = Σ credit. */
  async trialBalance(tenant: TenantContext, q: TrialBalanceQueryDto) {
    const scope = await this.access.scope(tenant);
    range(q);
    const net = sql`${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}`;
    const before = q.from
      ? sql`${acVoucher.voucherDate} < ${q.from}`
      : sql`false`;
    const inPeriod = q.from
      ? sql`${acVoucher.voucherDate} >= ${q.from}`
      : sql`true`;
    const cond = and(
      q.to ? lte(acVoucher.voucherDate, q.to) : undefined,
      branchCondition(acVoucher.branchId, q.branchId, scope),
    );
    const currency = await this.currency(tenant);
    const raw = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          ledgerId: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          nature: acLedger.nature,
          groupName: acGroup.name,
          opening: sql<string>`coalesce(sum(case when ${before} then ${net} else 0 end), 0)`,
          debit: sql<string>`coalesce(sum(case when ${inPeriod} then ${acVoucherLine.debitMinor} else 0 end), 0)`,
          credit: sql<string>`coalesce(sum(case when ${inPeriod} then ${acVoucherLine.creditMinor} else 0 end), 0)`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .innerJoin(acGroup, eq(acGroup.id, acLedger.groupId))
        .where(cond)
        .groupBy(acLedger.id, acGroup.name)
        .orderBy(asc(acLedger.code)),
    );
    const lines = raw
      .map((r) => ({
        r,
        row: trialBalanceRow({
          opening: big(r.opening),
          debit: big(r.debit),
          credit: big(r.credit),
        }),
      }))
      // A ledger that has activity but nets to nothing everywhere is noise.
      .filter(
        ({ row }) =>
          row.openingDebit +
            row.openingCredit +
            row.debit +
            row.credit +
            row.closingDebit +
            row.closingCredit >
          0n,
      );
    const totals = sumTrialBalance(lines.map((l) => l.row));
    const out = (v: bigint) => str(v);
    return {
      currency,
      from: q.from ?? null,
      to: q.to ?? null,
      rows: lines.map(({ r, row }) => ({
        ledgerId: r.ledgerId,
        code: r.code,
        name: r.name,
        nature: r.nature as AccountNature,
        groupName: r.groupName,
        openingDebitMinor: out(row.openingDebit),
        openingCreditMinor: out(row.openingCredit),
        debitMinor: out(row.debit),
        creditMinor: out(row.credit),
        closingDebitMinor: out(row.closingDebit),
        closingCreditMinor: out(row.closingCredit),
      })),
      totals: {
        openingDebitMinor: out(totals.openingDebit),
        openingCreditMinor: out(totals.openingCredit),
        debitMinor: out(totals.debit),
        creditMinor: out(totals.credit),
        closingDebitMinor: out(totals.closingDebit),
        closingCreditMinor: out(totals.closingCredit),
      },
      // False means the books are broken (cannot happen through PostingService); the report says so rather than hide it.
      balanced: totals.balanced,
    };
  }

  /** Every group and each ledger's net movement (debit minus credit) over the date bounds, for the statements. */
  private async statementData(
    tenant: TenantContext,
    bounds: {
      from?: string;
      to?: string;
      branchId?: string;
      costCentreId?: string;
      /** Leave year-end closing journals out: profit and loss shows a closed year's income and expense. */
      excludeClosing?: boolean;
    },
  ): Promise<{ groups: StmtGroup[]; ledgers: StmtLedger[] }> {
    const conds: SQL[] = [];
    if (bounds.excludeClosing) conds.push(sql`NOT ${acVoucher.isClosing}`);
    // The profit carried into equity on the balance sheet is summed from these same rows, so one branch's balance
    // sheet balances on its own.
    const scope = await this.access.scope(tenant);
    const inBranch = branchCondition(
      acVoucher.branchId,
      bounds.branchId,
      scope,
    );
    if (inBranch) conds.push(inBranch);
    if (bounds.from) conds.push(gte(acVoucher.voucherDate, bounds.from));
    if (bounds.to) conds.push(lte(acVoucher.voucherDate, bounds.to));
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const groups = await db.select().from(acGroup);
      const src = await lineSource(db, bounds.costCentreId);
      const net = sql<string>`coalesce(sum(${src.debitMinor} - ${src.creditMinor}), 0)`;
      const rows = await db
        .select({
          id: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          groupId: acLedger.groupId,
          net,
        })
        .from(src)
        .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, src.ledgerId))
        .where(conds.length ? and(...conds) : undefined)
        .groupBy(acLedger.id)
        .orderBy(asc(acLedger.code));
      return {
        groups: [...groups].sort(byGroupOrder).map((g) => ({
          id: g.id,
          name: g.name,
          nature: g.nature as AccountNature,
          parentId: g.parentId,
        })),
        ledgers: rows.map((r) => ({ ...r, net: big(r.net) })),
      };
    });
  }

  /** Income and expense over a period with group subtotals; profit is income minus expense (negative is a loss). */
  async profitLoss(tenant: TenantContext, q: ProfitLossQueryDto) {
    range(q);
    const currency = await this.currency(tenant);
    const { groups, ledgers } = await this.statementData(tenant, {
      ...q,
      excludeClosing: true,
    });
    const p = buildProfitLoss(groups, ledgers);
    return {
      currency,
      from: q.from ?? null,
      to: q.to ?? null,
      income: section(p.income),
      expense: section(p.expense),
      profitMinor: str(p.profit),
    };
  }

  /**
   * Assets, liabilities and equity as of a date, always from the start of the books. Income minus expense
   * since the last year-end close is shown inside equity as profit to date; closed years sit in retained
   * earnings through their closing journals.
   */
  async balanceSheet(tenant: TenantContext, q: BalanceSheetQueryDto) {
    range({ to: q.asOf });
    const currency = await this.currency(tenant);
    const { groups, ledgers } = await this.statementData(tenant, {
      to: q.asOf,
      branchId: q.branchId,
    });
    const b = buildBalanceSheet(groups, ledgers);
    return {
      currency,
      asOf: q.asOf ?? null,
      assets: section(b.assets),
      liabilities: section(b.liabilities),
      equity: section(b.equity),
      profitToDateMinor: str(b.profitToDate),
      equityTotalMinor: str(b.equityTotal),
      liabilitiesAndEquityMinor: str(b.liabilitiesAndEquity),
      balanced: b.balanced,
    };
  }
}

const node = (n: StmtNode): Record<string, unknown> => ({
  id: n.id,
  name: n.name,
  amountMinor: str(n.amount),
  ledgers: n.ledgers.map((l) => ({
    id: l.id,
    code: l.code,
    name: l.name,
    amountMinor: str(l.amount),
  })),
  children: n.children.map(node),
});
const section = (s: StmtSection) => ({
  totalMinor: str(s.total),
  groups: s.nodes.map(node),
});
