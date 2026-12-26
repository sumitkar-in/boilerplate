import { BadRequestException, Injectable } from '@nestjs/common';
import type { CashFlowClass } from '@boilerplate/contracts';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { branchCondition } from './branch-scope';
import {
  CashFlowRuleError,
  assertClassAllowed,
  buildCashFlow,
  classOf,
  type FlowSection,
} from './domain/cash-flow';
import { ReportRangeError, assertRange } from './domain/reports';
import type { TrialBalanceQueryDto } from './dto/report-query.dto';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';
import { acSettings, acVoucher, acVoucherLine } from './entities/voucher';

const section = (s: FlowSection) => ({
  totalMinor: s.total.toString(),
  lines: s.lines.map(({ amount, ...line }) => ({
    ...line,
    amountMinor: amount.toString(),
  })),
});

/** The cash flow statement (indirect method) and the class of each balance sheet group. */
@Injectable()
export class CashFlowService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly audit: AuditLogService,
  ) {}

  async report(tenant: TenantContext, q: TrialBalanceQueryDto) {
    try {
      assertRange(q.from, q.to);
    } catch (e) {
      if (e instanceof ReportRangeError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const scope = await this.access.scope(tenant);
    const net = sql`${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}`;
    const before = q.from
      ? sql`${acVoucher.voucherDate} < ${q.from}`
      : sql`false`;
    const data = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db
        .select({ c: acSettings.baseCurrency })
        .from(acSettings);
      const groups = await db.select().from(acGroup);
      const rows = await db
        .select({
          id: acLedger.id,
          code: acLedger.code,
          name: acLedger.name,
          groupId: acLedger.groupId,
          opening: sql<string>`coalesce(sum(case when ${before} then ${net} else 0 end), 0)`,
          movement: sql<string>`coalesce(sum(case when ${before} then 0 else ${net} end), 0)`,
        })
        .from(acVoucherLine)
        .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
        .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
        .where(
          and(
            q.to ? lte(acVoucher.voucherDate, q.to) : undefined,
            // A year-end close moves profit into equity without moving money.
            sql`NOT ${acVoucher.isClosing}`,
            branchCondition(acVoucher.branchId, q.branchId, scope),
          ),
        )
        .groupBy(acLedger.id)
        .orderBy(asc(acLedger.code));
      return { currency: settings?.c ?? null, groups, rows };
    });
    const flow = buildCashFlow(
      data.groups.map((g) => ({
        ...g,
        nature: g.nature as never,
      })),
      data.rows.map((r) => ({
        ...r,
        opening: BigInt(r.opening),
        movement: BigInt(r.movement),
      })),
    );
    return {
      currency: data.currency,
      from: q.from ?? null,
      to: q.to ?? null,
      profitMinor: flow.profit.toString(),
      operating: section(flow.operating),
      investing: section(flow.investing),
      financing: section(flow.financing),
      openingCashMinor: flow.openingCash.toString(),
      netChangeMinor: flow.netChange.toString(),
      closingCashMinor: flow.closingCash.toString(),
      cashConfigured: flow.cashConfigured,
      balanced: flow.balanced,
    };
  }

  /** Every balance sheet group with its own class and the one that applies. */
  async classes(tenant: TenantContext) {
    const groups = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acGroup).orderBy(asc(acGroup.name)),
    );
    const byId = new Map(
      groups.map((g) => [g.id, { ...g, nature: g.nature as never }]),
    );
    return groups
      .filter((g) => g.nature !== 'income' && g.nature !== 'expense')
      .map((g) => ({
        groupId: g.id,
        name: g.name,
        nature: g.nature,
        parentId: g.parentId,
        cashFlowClass: g.cashFlowClass,
        effective: classOf(g.id, byId),
      }));
  }

  async setClass(
    tenant: TenantContext,
    groupId: string,
    cashFlowClass: CashFlowClass | null,
  ) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [group] = await db
        .select({ nature: acGroup.nature })
        .from(acGroup)
        .where(eq(acGroup.id, groupId));
      assertFound(group, 'Group');
      try {
        if (cashFlowClass)
          assertClassAllowed(group.nature as never, cashFlowClass);
      } catch (e) {
        if (e instanceof CashFlowRuleError)
          throw new BadRequestException(e.message);
        throw e;
      }
      await db
        .update(acGroup)
        .set({ cashFlowClass, updatedAt: new Date() })
        .where(eq(acGroup.id, groupId));
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.cash-flow-class',
      metadata: { groupId, cashFlowClass },
    });
    return this.classes(tenant);
  }
}
