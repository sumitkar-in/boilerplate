import { BadRequestException, Injectable } from '@nestjs/common';
import type { AccountNature } from '@boilerplate/contracts';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { branchCondition } from './branch-scope';
import { byGroupOrder } from './domain/group-tree';
import { TooManyColumnsError } from './domain/period-columns';
import {
  reportColumns,
  ReportColumnsError,
  type ReportColumn as Column,
} from './domain/report-columns';
import { assertRange, ReportRangeError } from './domain/reports';
import {
  buildSectionedProfitLoss,
  type SectionLedger,
} from './domain/sections';
import type { SectionedProfitLossQueryDto } from './dto/report-query.dto';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher } from './entities/voucher';
import { lineSource } from './line-source';
import { STATEMENT_SECTIONS_PRESET } from './rules/presets/statement-sections-default';
import { ACCOUNTING_STATEMENT_LIMITS } from './statement-limits';

const strings = (v: bigint[]) => v.map(String);

/** The profit and loss by section, with a column a period and the year before alongside. */
@Injectable()
export class StatementColumnsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  async profitLoss(tenant: TenantContext, q: SectionedProfitLossQueryDto) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db.select().from(acSettings);
      const columns = this.columns(q, settings?.fiscalYearStartMonth ?? 1);
      const groups = [...(await db.select().from(acGroup))].sort(byGroupOrder);
      const ledgers = new Map<string, SectionLedger>();
      for (const previous of q.compare ? [false, true] : [false])
        await this.fill(db, q, columns, previous, scope, ledgers);
      const report = buildSectionedProfitLoss(
        groups.map((g) => ({ ...g, nature: g.nature as AccountNature })),
        [...ledgers.values()],
        columns.length,
        STATEMENT_SECTIONS_PRESET.data.fallback,
      );
      return {
        currency: settings?.baseCurrency ?? null,
        columns: columns.map((c) => ({
          from: c.from ?? null,
          to: c.to ?? null,
          previous: c.previous,
        })),
        sections: Object.entries(report.sections).map(([key, s]) => ({
          key,
          totalsMinor: strings(s.totals),
          lines: s.lines.map(({ amounts, ...line }) => ({
            ...line,
            amountsMinor: strings(amounts),
          })),
        })),
        grossProfitMinor: strings(report.grossProfit),
        operatingProfitMinor: strings(report.operatingProfit),
        profitBeforeTaxMinor: strings(report.profitBeforeTax),
        netProfitMinor: strings(report.netProfit),
      };
    });
  }

  private columns(
    q: SectionedProfitLossQueryDto,
    fiscalStart: number,
  ): Column[] {
    try {
      assertRange(q.from, q.to);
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

  /** One query over the whole range, by ledger and month; a column is the months inside it. */
  private async fill(
    db: NodePgDatabase,
    q: SectionedProfitLossQueryDto,
    columns: Column[],
    previous: boolean,
    scope: Awaited<ReturnType<BranchAccessService['scope']>>,
    ledgers: Map<string, SectionLedger>,
  ) {
    const mine = columns
      .map((c, index) => ({ ...c, index }))
      .filter((c) => c.previous === previous);
    const from = mine[0].from;
    const to = mine[mine.length - 1].to;
    const src = await lineSource(db, q.costCentreId);
    const month = sql<string>`to_char(${acVoucher.voucherDate}, 'YYYY-MM')`;
    const rows = await db
      .select({
        id: acLedger.id,
        code: acLedger.code,
        name: acLedger.name,
        groupId: acLedger.groupId,
        month,
        net: sql<string>`coalesce(sum(${src.debitMinor} - ${src.creditMinor}), 0)::text`,
      })
      .from(src)
      .innerJoin(acVoucher, eq(acVoucher.id, src.voucherId))
      .innerJoin(acLedger, eq(acLedger.id, src.ledgerId))
      .where(
        and(
          // A year-end close empties income and expense; the statement shows what they were.
          sql`NOT ${acVoucher.isClosing}`,
          branchCondition(acVoucher.branchId, q.branchId, scope),
          from ? gte(acVoucher.voucherDate, from) : undefined,
          to ? lte(acVoucher.voucherDate, to) : undefined,
        ),
      )
      .groupBy(acLedger.id, month)
      .orderBy(asc(acLedger.code));
    for (const r of rows) {
      const ledger = ledgers.get(r.id) ?? {
        id: r.id,
        code: r.code,
        name: r.name,
        groupId: r.groupId,
        nets: Array<bigint>(columns.length).fill(0n),
      };
      ledgers.set(r.id, ledger);
      // Without columns there is one, and every month belongs to it.
      const column =
        mine.length === 1
          ? mine[0]
          : mine.find(
              (c) =>
                r.month >= c.from!.slice(0, 7) && r.month <= c.to!.slice(0, 7),
            );
      if (column) ledger.nets[column.index] += BigInt(r.net);
    }
  }
}
