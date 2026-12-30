import { BranchAccessService } from '../../core/org';
import { voucherBranchCondition } from './branch-scope';
import { BadRequestException, Injectable } from '@nestjs/common';
import { and, eq, inArray, lte, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AgeingError,
  ageBills,
  bucketLabels,
  parseEdges,
} from './domain/ageing';
import type { AgeingQueryDto } from './dto/report-query.dto';
import { AccountingSettingsService } from './settings.service';
import { acBill } from './entities/bill';
import { acParty } from './entities/party';
import { acVoucher } from './entities/voucher';

/** Receivables or payables ageing as of a date, from bills and allocations; nothing stored. */
@Injectable()
export class AgeingService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: AccountingSettingsService,
    private readonly access: BranchAccessService,
    private readonly clock: TenantClock,
  ) {}

  async ageing(tenant: TenantContext, q: AgeingQueryDto) {
    const scope = await this.access.scope(tenant);
    const direction = q.direction ?? 'receivable';
    const asOf = q.asOf ?? (await this.clock.today(tenant));
    let edges: number[];
    try {
      const own = await this.tenantDb.withTenantDb(tenant, (db) =>
        this.settings.ageingEdges(db),
      );
      edges = parseEdges(q.edges, own ?? undefined);
    } catch (e) {
      if (e instanceof AgeingError) throw new BadRequestException(e.message);
      throw e;
    }
    const reversal = alias(acVoucher, 'reversal');
    // Outstanding as of the date: only allocations dated on or before it count, and a reversal counts only once
    // the reversal voucher itself is dated on or before it.
    const outstanding = sql<string>`(${acBill.amountMinor} - COALESCE((
      SELECT SUM(CASE WHEN a.reversal_of_id IS NULL THEN a.amount_minor ELSE -a.amount_minor END)
      FROM ac_bill_allocations a WHERE a.bill_id = ${acBill.id} AND a.allocated_on <= ${asOf}::date), 0))`;
    const where: SQL[] = [
      eq(acBill.direction, direction),
      lte(acBill.billDate, asOf),
      sql`(${reversal.id} IS NULL OR ${reversal.voucherDate} > ${asOf}::date)`,
      sql`${outstanding} > 0`,
    ];
    if (q.partyId) where.push(eq(acBill.partyId, q.partyId));
    // A bill belongs to the branch of the voucher that raised it. A receipt in another branch can still settle
    // it, so one branch's ageing equals its receivable control balance only when allocation stays inside the branch.
    const inBranch = voucherBranchCondition(
      acBill.voucherId,
      q.branchId,
      scope,
    );
    if (inBranch) where.push(inBranch);

    const bills = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          partyId: acBill.partyId,
          dueDate: acBill.dueDate,
          outstanding: sql<string>`${outstanding}::text`,
          currency: acBill.currency,
        })
        .from(acBill)
        .leftJoin(reversal, eq(reversal.reversalOfId, acBill.voucherId))
        .where(and(...where)),
    );
    let aged: ReturnType<typeof ageBills>;
    try {
      aged = ageBills(
        bills.map((b) => ({
          partyId: b.partyId,
          dueDate: b.dueDate,
          outstanding: BigInt(b.outstanding),
        })),
        asOf,
        edges,
      );
    } catch (e) {
      if (e instanceof AgeingError) throw new BadRequestException(e.message);
      throw e;
    }
    const ids = aged.rows.map((r) => r.partyId);
    const parties = ids.length
      ? await this.tenantDb.withTenantDb(tenant, (db) =>
          db
            .select({ id: acParty.id, code: acParty.code, name: acParty.name })
            .from(acParty)
            .where(inArray(acParty.id, ids)),
        )
      : [];
    const byId = new Map(parties.map((p) => [p.id, p]));
    const str = (xs: bigint[]) => xs.map((x) => x.toString());
    return {
      direction,
      asOf,
      edges,
      buckets: bucketLabels(edges),
      currency: bills[0]?.currency ?? null,
      rows: aged.rows
        .map((r) => ({
          partyId: r.partyId,
          partyCode: byId.get(r.partyId)?.code ?? '',
          partyName: byId.get(r.partyId)?.name ?? '',
          bucketsMinor: str(r.buckets),
          totalMinor: r.total.toString(),
        }))
        .sort((a, b) => a.partyCode.localeCompare(b.partyCode)),
      totalsMinor: str(aged.totals),
      totalMinor: aged.total.toString(),
    };
  }
}
