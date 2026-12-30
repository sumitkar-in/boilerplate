import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
  type TrialBalanceRow,
} from './domain/reports';
import { yearEarlier } from './domain/period-columns';
import {
  buildBalanceSheet,
  onTheirOwnSide,
  type TwoSided,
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
  TrialBalanceOptionsDto,
  ProfitLossQueryDto,
} from './dto/report-query.dto';
import { byGroupOrder } from './domain/group-tree';
import { previousPeriod } from './domain/periods-compare';
import { acBankAccount } from './entities/bank-account';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acVoucherType } from './entities/voucher-type';
import { acSettings, acVoucher } from './entities/voucher';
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
  /** Count and total of the whole range by voucher type, day or month. */
  private dayBookGroups(
    db: NodePgDatabase,
    by: 'type' | 'date' | 'month',
    cond?: SQL,
  ) {
    const key = {
      type: sql<string>`${acVoucherType.name}`,
      date: sql<string>`${acVoucher.voucherDate}::text`,
      month: sql<string>`to_char(${acVoucher.voucherDate}, 'YYYY-MM')`,
    }[by];
    return db
      .select({
        key,
        count: sql<number>`count(*)::int`,
        totalMinor: sql<string>`sum(${acVoucher.totalMinor})::text`,
      })
      .from(acVoucher)
      .innerJoin(acVoucherType, eq(acVoucherType.id, acVoucher.voucherTypeId))
      .where(cond)
      .groupBy(sql`1`)
      .orderBy(sql`1`);
  }

  async dayBook(tenant: TenantContext, q: DayBookQueryDto) {
    const scope = await this.access.scope(tenant);
    range(q);
    const where: SQL[] = [];
    if (q.from) where.push(gte(acVoucher.voucherDate, q.from));
    if (q.to) where.push(lte(acVoucher.voucherDate, q.to));
    if (q.voucherTypeId)
      where.push(eq(acVoucher.voucherTypeId, q.voucherTypeId));
    if (q.kind)
      where.push(
        sql`${acVoucher.voucherTypeId} in (select ${acVoucherType.id} from ${acVoucherType}
          where ${acVoucherType.kind} = ${q.kind})`,
      );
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
      const groups = q.groupBy
        ? await this.dayBookGroups(db, q.groupBy, cond)
        : undefined;
      return {
        groups,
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

      // The running balance is worked out over every line of the ledger in the range, and only then filtered,
      // so a filtered or later page shows the same balance against the same line.
      const gl = db
        .select({
          voucherId: sql<string>`${acVoucher.id}`.as('gl_voucher_id'),
          lineNo: sql<number>`${src.lineNo}`.as('gl_line_no'),
          number: sql<string>`${acVoucher.number}`.as('gl_number'),
          reference: sql<
            string | null
          >`nullif(concat_ws(' · ', ${acVoucher.reference}, ${acVoucher.instrumentNo}, ${acVoucher.instrumentDate}::text), '')`.as(
            'gl_reference',
          ),
          kind: sql<string>`(select t.kind from ac_voucher_types t where t.id = ${acVoucher.voucherTypeId})`.as(
            'gl_kind',
          ),
          voucherDate: sql<string>`${acVoucher.voucherDate}::text`.as(
            'gl_date',
          ),
          createdAt: sql<string>`${acVoucher.createdAt}`.as('gl_created'),
          narration:
            sql<string>`coalesce(nullif(${src.narration}, ''), ${acVoucher.narration})`.as(
              'gl_narration',
            ),
          debit: sql<string>`${src.debitMinor}`.as('gl_debit'),
          credit: sql<string>`${src.creditMinor}`.as('gl_credit'),
          reversed:
            sql<boolean>`(${acVoucher.reversalOfId} is not null or exists (select 1 from ac_vouchers r where r.reversal_of_id = ${acVoucher.id}))`.as(
              'gl_reversed',
            ),
          counter:
            sql<string>`(select string_agg(distinct a.name, ', ' order by a.name) from ac_voucher_lines o join ac_ledgers a on a.id = o.ledger_id where o.voucher_id = ${acVoucher.id} and o.ledger_id <> ${q.ledgerId})`.as(
              'gl_counter',
            ),
          running:
            sql<string>`${opening}::numeric + sum(${net}) over (order by ${acVoucher.voucherDate}, ${acVoucher.createdAt}, ${acVoucher.id}, ${src.lineNo} rows between unbounded preceding and current row)`.as(
              'gl_running',
            ),
        })
        .from(src)
        .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
        .where(cond)
        .as('gl');
      const rowFilter = and(
        q.kind ? eq(gl.kind, q.kind) : undefined,
        q.side === 'debit' ? sql`${gl.debit} > 0` : undefined,
        q.side === 'credit' ? sql`${gl.credit} > 0` : undefined,
        q.reversed === 'hide' ? sql`not ${gl.reversed}` : undefined,
        q.find
          ? sql`(${gl.number} ilike ${like(q.find)} or ${gl.reference} ilike ${like(q.find)})`
          : undefined,
      );
      const lines = await db
        .select()
        .from(gl)
        .where(rowFilter)
        .orderBy(
          asc(gl.voucherDate),
          asc(gl.createdAt),
          asc(gl.voucherId),
          asc(gl.lineNo),
        )
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({
          debit: sql<string>`coalesce(sum(${src.debitMinor}), 0)`,
          credit: sql<string>`coalesce(sum(${src.creditMinor}), 0)`,
        })
        .from(src)
        .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
        .where(cond);
      const [matched] = await db
        .select({
          total: count(),
          debit: sql<string>`coalesce(sum(${gl.debit}), 0)`,
          credit: sql<string>`coalesce(sum(${gl.credit}), 0)`,
        })
        .from(gl)
        .where(rowFilter);
      const debit = big(agg.debit);
      const credit = big(agg.credit);
      // The same number of days immediately before, when both ends of the range are given.
      let previous: { debitMinor: string; creditMinor: string } | null = null;
      if (q.from && q.to) {
        const before = previousPeriod(q.from, q.to);
        const [p] = await db
          .select({
            debit: sql<string>`coalesce(sum(${src.debitMinor}), 0)`,
            credit: sql<string>`coalesce(sum(${src.creditMinor}), 0)`,
          })
          .from(src)
          .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
          .where(
            and(
              mine,
              inBranch,
              gte(acVoucher.voucherDate, before.from),
              lte(acVoucher.voucherDate, before.to),
            ),
          );
        previous = {
          debitMinor: str(big(p.debit)),
          creditMinor: str(big(p.credit)),
        };
      }
      return {
        currency,
        ledger,
        from: q.from ?? null,
        to: q.to ?? null,
        opening: balance(opening),
        periodDebitMinor: str(debit),
        periodCreditMinor: str(credit),
        closing: balance(opening + signed(debit, credit)),
        previous,
        matchedDebitMinor: str(big(matched.debit)),
        matchedCreditMinor: str(big(matched.credit)),
        rows: lines.map((l) => ({
          voucherId: l.voucherId,
          lineNo: Number(l.lineNo),
          number: l.number,
          reference: l.reference,
          voucherDate: l.voucherDate,
          narration: l.narration,
          counter: l.counter,
          reversed: l.reversed,
          debitMinor: str(big(l.debit)),
          creditMinor: str(big(l.credit)),
          balance: balance(big(l.running)),
        })),
        total: Number(matched.total),
        limit,
        offset,
      };
    });
  }

  /** Every ledger with movement or a balance: opening, period debit and credit, closing. Σ debit = Σ credit. */
  async trialBalance(tenant: TenantContext, q: TrialBalanceOptionsDto) {
    const scope = await this.access.scope(tenant);
    range(q);
    if (q.compare && (!q.from || !q.to))
      throw new BadRequestException(
        'A comparison needs both a from and a to date',
      );
    const currency = await this.currency(tenant);
    const now = await this.trialLines(tenant, q, scope);
    const before = q.compare
      ? await this.trialLines(
          tenant,
          { ...q, from: yearEarlier(q.from!), to: yearEarlier(q.to!) },
          scope,
        )
      : [];
    const empty = { opening: 0n, debit: 0n, credit: 0n };
    const everyLedger =
      q.includeZero === 'true' ? await this.ledgerNames(tenant) : [];
    const ledgers = new Map(
      [...everyLedger, ...before, ...now].map((r) => [r.ledgerId, r]),
    );
    const current = new Map(now.map((r) => [r.ledgerId, r]));
    const previous = new Map(before.map((r) => [r.ledgerId, r]));
    const lines = [...ledgers.values()]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((r) => ({
        r,
        row: trialBalanceRow(current.get(r.ledgerId)?.amounts ?? empty),
        last: trialBalanceRow(previous.get(r.ledgerId)?.amounts ?? empty),
      }))
      // A ledger that has activity but nets to nothing everywhere is noise, unless every ledger was asked for.
      .filter(
        ({ row, last }) =>
          q.includeZero === 'true' || !isBlank(row) || !isBlank(last),
      );
    const totals = sumTrialBalance(lines.map((l) => l.row));
    const names = [...new Set(lines.map((l) => l.r.groupName))].sort((a, b) =>
      a.localeCompare(b),
    );
    return {
      currency,
      from: q.from ?? null,
      to: q.to ?? null,
      rows: lines.map(({ r, row, last }) => ({
        ledgerId: r.ledgerId,
        code: r.code,
        name: r.name,
        nature: r.nature as AccountNature,
        groupName: r.groupName,
        ...minorColumns(row),
        ...(q.compare && {
          previousDebitMinor: str(last.closingDebit),
          previousCreditMinor: str(last.closingCredit),
        }),
      })),
      // Each column is added up on its own, so the subtotals always add up to the totals.
      groups: names.map((name) => {
        const mine = lines.filter((l) => l.r.groupName === name);
        return {
          name,
          ...minorColumns(sumTrialBalance(mine.map((l) => l.row))),
          ...(q.compare && previousTotals(mine.map((l) => l.last))),
        };
      }),
      totals: {
        ...minorColumns(totals),
        ...(q.compare && previousTotals(lines.map((l) => l.last))),
      },
      balanced: totals.balanced,
      // Amounts without a cost centre are left out of a cost centre view, so its two sides can differ.
      mayNotBalance: Boolean(q.costCentreId),
    };
  }

  private async trialLines(
    tenant: TenantContext,
    q: TrialBalanceOptionsDto,
    scope: Awaited<ReturnType<BranchAccessService['scope']>>,
  ) {
    const before = q.from
      ? sql`${acVoucher.voucherDate} < ${q.from}`
      : sql`false`;
    const inPeriod = q.from
      ? sql`${acVoucher.voucherDate} >= ${q.from}`
      : sql`true`;
    const raw = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const src = await lineSource(db, q.costCentreId);
      const net = sql`${src.debitMinor} - ${src.creditMinor}`;
      return db
        .select({
          ledgerId: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          nature: acLedger.nature,
          groupName: acGroup.name,
          opening: sql<string>`coalesce(sum(case when ${before} then ${net} else 0 end), 0)`,
          debit: sql<string>`coalesce(sum(case when ${inPeriod} then ${src.debitMinor} else 0 end), 0)`,
          credit: sql<string>`coalesce(sum(case when ${inPeriod} then ${src.creditMinor} else 0 end), 0)`,
        })
        .from(src)
        .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, src.ledgerId))
        .innerJoin(acGroup, eq(acGroup.id, acLedger.groupId))
        .where(
          and(
            q.to ? lte(acVoucher.voucherDate, q.to) : undefined,
            branchCondition(acVoucher.branchId, q.branchId, scope),
          ),
        )
        .groupBy(acLedger.id, acGroup.name);
    });
    return raw.map(({ opening, debit, credit, ...r }) => ({
      ...r,
      amounts: {
        opening: big(opening),
        debit: big(debit),
        credit: big(credit),
      },
    }));
  }

  private ledgerNames(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          ledgerId: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          nature: acLedger.nature,
          groupName: acGroup.name,
        })
        .from(acLedger)
        .innerJoin(acGroup, eq(acGroup.id, acLedger.groupId)),
    );
  }

  /** Every group and each ledger's net movement (debit minus credit) over the date bounds, for the statements. */
  /** Groups in chart order and each ledger's movement between the bounds. */
  async statementData(
    tenant: TenantContext,
    bounds: {
      from?: string;
      to?: string;
      branchId?: string;
      costCentreId?: string;
      /** Leave year-end closing journals out: profit and loss shows a closed year's income and expense. */
      excludeClosing?: boolean;
      /** For a balance sheet: advances and overdrafts on the side they belong to. */
      ownSide?: boolean;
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
      const data = {
        groups: [...groups].sort(byGroupOrder).map((g) => ({
          id: g.id,
          name: g.name,
          nature: g.nature as AccountNature,
          parentId: g.parentId,
        })),
        ledgers: rows.map((r) => ({ ...r, net: big(r.net) })),
      };
      if (!bounds.ownSide) return data;
      const parent = (code: string) =>
        groups.find((g) => g.templateCode === code)?.id ?? null;
      return onTheirOwnSide(
        data.groups,
        data.ledgers,
        await this.twoSided(db),
        {
          asset: parent('current-assets'),
          liability: parent('current-liabilities'),
        },
      );
    });
  }

  /** The ledgers of parties and bank accounts, by what they are. */
  private async twoSided(db: NodePgDatabase) {
    const parties = await db
      .select({
        receivable: acParty.receivableLedgerId,
        payable: acParty.payableLedgerId,
      })
      .from(acParty);
    const banks = await db
      .select({ ledgerId: acBankAccount.ledgerId })
      .from(acBankAccount);
    const kinds = new Map<string, TwoSided>();
    for (const p of parties) {
      if (p.receivable) kinds.set(p.receivable, 'receivable');
      if (p.payable) kinds.set(p.payable, 'payable');
    }
    for (const b of banks) kinds.set(b.ledgerId, 'bank');
    return kinds;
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
      ownSide: true,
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

const isBlank = (r: TrialBalanceRow) =>
  r.openingDebit +
    r.openingCredit +
    r.debit +
    r.credit +
    r.closingDebit +
    r.closingCredit ===
  0n;
const minorColumns = (r: TrialBalanceRow) => ({
  openingDebitMinor: str(r.openingDebit),
  openingCreditMinor: str(r.openingCredit),
  debitMinor: str(r.debit),
  creditMinor: str(r.credit),
  closingDebitMinor: str(r.closingDebit),
  closingCreditMinor: str(r.closingCredit),
});
const previousTotals = (rows: TrialBalanceRow[]) => {
  const t = sumTrialBalance(rows);
  return {
    previousDebitMinor: str(t.closingDebit),
    previousCreditMinor: str(t.closingCredit),
  };
};

const like = (term: string) => `%${term.replace(/[\\%_]/g, '\\$&')}%`;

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
