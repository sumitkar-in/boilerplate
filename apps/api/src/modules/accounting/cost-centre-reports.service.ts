import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { branchCondition } from './branch-scope';
import {
  UNASSIGNED,
  profitLossByBranch,
  type ColumnRow,
  type LedgerNet,
} from './domain/branch-columns';
import { ReportRangeError, assertRange } from './domain/reports';
import type { ByCostCentreQueryDto } from './dto/report-query.dto';
import { acCostCentre, acLineCostCentre } from './entities/cost-centre';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';

const texts = (values: Record<string, bigint>) =>
  Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.toString()]));

/**
 * Profit and loss with a column per cost centre (each centre's own amounts, so the columns add up), one for
 * amounts with no centre, and the total. The pivot is the branch one with cost centres as the columns.
 */
@Injectable()
export class CostCentreReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  async profitLoss(tenant: TenantContext, q: ByCostCentreQueryDto) {
    try {
      assertRange(q.from, q.to);
    } catch (e) {
      if (e instanceof ReportRangeError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const scope = await this.access.scope(tenant);
    const where: SQL[] = [];
    const inBranch = branchCondition(acVoucher.branchId, q.branchId, scope);
    if (inBranch) where.push(inBranch);
    if (q.from) where.push(gte(acVoucher.voucherDate, q.from));
    if (q.to) where.push(lte(acVoucher.voucherDate, q.to));
    // Year-end closing journals stay out of the cost centre profit and loss, as in the main one.
    where.push(sql`NOT ${acVoucher.isClosing}`);
    const cond = where.length ? and(...where) : undefined;
    const data = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db
        .select({ c: acSettings.baseCurrency })
        .from(acSettings);
      const centres = await db
        .select({
          key: acCostCentre.id,
          code: acCostCentre.code,
          name: acCostCentre.name,
        })
        .from(acCostCentre)
        .orderBy(asc(acCostCentre.code));
      const ledger = {
        ledgerId: acLedger.id,
        code: acLedger.code,
        name: acLedger.name,
        nature: acLedger.nature,
      };
      const totals = await db
        .select({
          ...ledger,
          net: sql<string>`sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor})`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(cond)
        .groupBy(acLedger.id);
      const shared = await db
        .select({
          ...ledger,
          centreId: acLineCostCentre.costCentreId,
          net: sql<string>`sum(case when ${acVoucherLine.debitMinor} > 0 then ${acLineCostCentre.amountMinor} else -${acLineCostCentre.amountMinor} end)`,
        })
        .from(acLineCostCentre)
        .innerJoin(
          acVoucherLine,
          and(
            eq(acVoucherLine.voucherId, acLineCostCentre.voucherId),
            eq(acVoucherLine.lineNo, acLineCostCentre.lineNo),
          ),
        )
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(cond)
        .groupBy(acLedger.id, acLineCostCentre.costCentreId);
      return { currency: settings?.c ?? null, centres, totals, shared };
    });

    // What is left of a ledger after its allocations is the column without a cost centre.
    const rest = new Map(data.totals.map((t) => [t.ledgerId, BigInt(t.net)]));
    const cells: LedgerNet[] = data.shared.map(({ centreId, ...s }) => {
      rest.set(s.ledgerId, rest.get(s.ledgerId)! - BigInt(s.net));
      return { ...s, branchKey: centreId, net: BigInt(s.net) };
    });
    for (const t of data.totals) {
      cells.push({ ...t, branchKey: UNASSIGNED, net: rest.get(t.ledgerId)! });
    }
    const columns = [...data.centres.map((c) => c.key), UNASSIGNED];
    const p = profitLossByBranch(cells, columns);
    const row = (r: ColumnRow) => ({
      ledgerId: r.ledgerId,
      code: r.code,
      name: r.name,
      byCostCentre: texts(r.byBranch),
      totalMinor: r.total.toString(),
    });
    const sum = (t: { byBranch: Record<string, bigint>; total: bigint }) => ({
      byCostCentre: texts(t.byBranch),
      totalMinor: t.total.toString(),
    });
    return {
      currency: data.currency,
      from: q.from ?? null,
      to: q.to ?? null,
      costCentres: data.centres,
      unassignedKey: UNASSIGNED,
      income: p.income.map(row),
      incomeTotals: sum(p.incomeTotals),
      expense: p.expense.map(row),
      expenseTotals: sum(p.expenseTotals),
      profit: sum(p.profit),
    };
  }
}
