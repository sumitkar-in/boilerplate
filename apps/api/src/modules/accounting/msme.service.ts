import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { voucherBranchCondition } from './branch-scope';
import type { MsmeDuesQueryDto } from './dto/msme.dto';
import { acBill } from './entities/bill';
import { acParty } from './entities/party';
import { acPartyDetails } from './entities/party-details';
import { acVoucher } from './entities/voucher';
import { msmeRulesOn } from './rules/presets/msme-in';

/** Bills of micro and small suppliers with the last day the law gives to pay them. */
@Injectable()
export class MsmeService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly clock: TenantClock,
  ) {}

  async dues(tenant: TenantContext, q: MsmeDuesQueryDto) {
    const scope = await this.access.scope(tenant);
    const asOf = q.asOf ?? (await this.clock.today(tenant));
    const { limit = 50, offset = 0 } = q;
    const rule = msmeRulesOn(asOf);
    const reversal = alias(acVoucher, 'reversal');
    const billDate = sql<string>`COALESCE(${acBill.documentDate}, ${acBill.billDate})`;
    const payBy = sql<string>`(${billDate} + LEAST(COALESCE(${acPartyDetails.agreedCreditDays}, ${rule.daysWithoutAgreement}::int), ${rule.maxDays}::int)::int)`;
    // As of the date: later payments and reversals do not count.
    const outstanding = sql<string>`(${acBill.amountMinor} - COALESCE((
      SELECT SUM(CASE WHEN a.reversal_of_id IS NULL THEN a.amount_minor ELSE -a.amount_minor END)
      FROM ac_bill_allocations a WHERE a.bill_id = ${acBill.id} AND a.allocated_on <= ${asOf}::date), 0))`;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const where = and(
        eq(acBill.direction, 'payable'),
        inArray(acPartyDetails.msmeClass, rule.classes),
        lte(acBill.billDate, asOf),
        sql`(${reversal.id} IS NULL OR ${reversal.voucherDate} > ${asOf}::date)`,
        sql`${outstanding} > 0`,
        q.late === 'true' ? sql`${payBy} < ${asOf}::date` : undefined,
        voucherBranchCondition(acBill.voucherId, undefined, scope),
      );
      const [sum] = await db
        .select({
          total: sql<number>`count(*)::int`,
          late: sql<string>`COALESCE(sum(${outstanding}) FILTER (WHERE ${payBy} < ${asOf}::date), 0)::text`,
        })
        .from(acBill)
        .innerJoin(acPartyDetails, eq(acPartyDetails.partyId, acBill.partyId))
        .leftJoin(reversal, eq(reversal.reversalOfId, acBill.voucherId))
        .where(where);
      const rows = await db
        .select({
          id: acBill.id,
          partyName: acParty.name,
          msmeClass: acPartyDetails.msmeClass,
          billNo: acBill.billNo,
          billDate: sql<string>`${billDate}::text`,
          payBy: sql<string>`${payBy}::text`,
          daysLate: sql<number>`GREATEST(${asOf}::date - ${payBy}, 0)::int`,
          currency: acBill.currency,
          outstandingMinor: sql<string>`${outstanding}::text`,
        })
        .from(acBill)
        .innerJoin(acParty, eq(acParty.id, acBill.partyId))
        .innerJoin(acPartyDetails, eq(acPartyDetails.partyId, acBill.partyId))
        .leftJoin(reversal, eq(reversal.reversalOfId, acBill.voucherId))
        .where(where)
        .orderBy(asc(payBy), asc(acBill.id))
        .limit(limit)
        .offset(offset);
      return {
        asOf,
        lateMinor: sum.late,
        rows,
        total: sum.total,
        limit,
        offset,
      };
    });
  }
}
