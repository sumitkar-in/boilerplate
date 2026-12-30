import { BranchAccessService } from '../../core/org';
import { branchCondition, scopeCondition } from './branch-scope';
import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  isNotNull,
  isNull,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { BillsQueryDto } from './dto/bills-query.dto';
import { acBill } from './entities/bill';
import { acParty } from './entities/party';
import { acVoucher } from './entities/voucher';

/** Outstanding on a bill: its amount minus net allocations (allocations minus their reversals). */
const OUTSTANDING = sql`(${acBill.amountMinor} - ac_net_allocated_to_bill(${acBill.id}))`;

/**
 * Read side of bills. Bills are created only by `PostingService` (a voucher line with a `bill` block) and are
 * insert-only. `reversed`: its voucher was reversed. `settled`: fully allocated. `open`: still outstanding.
 */
@Injectable()
export class BillsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  private select(
    db: Parameters<Parameters<TenantDbService['withTenantDb']>[1]>[0],
  ) {
    const reversal = alias(acVoucher, 'reversal');
    const query = db
      .select({
        id: acBill.id,
        partyId: acBill.partyId,
        partyCode: acParty.code,
        partyName: acParty.name,
        direction: acBill.direction,
        voucherId: acBill.voucherId,
        voucherNumber: acVoucher.number,
        branchId: acVoucher.branchId,
        lineNo: acBill.lineNo,
        billNo: acBill.billNo,
        billDate: acBill.billDate,
        documentDate: sql<string>`coalesce(${acBill.documentDate}, ${acBill.billDate})::text`,
        dueDate: acBill.dueDate,
        currency: acBill.currency,
        amountMinor: acBill.amountMinor,
        outstanding: sql<string>`${OUTSTANDING}::text`,
        reversalId: reversal.id,
      })
      .from(acBill)
      .innerJoin(acParty, eq(acParty.id, acBill.partyId))
      .innerJoin(acVoucher, eq(acVoucher.id, acBill.voucherId))
      .leftJoin(reversal, eq(reversal.reversalOfId, acBill.voucherId));
    return { query, reversal };
  }

  private shape(r: {
    amountMinor: bigint;
    outstanding: string;
    reversalId: string | null;
    [k: string]: unknown;
  }) {
    const { reversalId, amountMinor, outstanding, ...rest } = r;
    const reversed = reversalId !== null;
    const left = reversed ? '0' : outstanding;
    return {
      ...rest,
      amountMinor: amountMinor.toString(),
      allocatedMinor: (amountMinor - BigInt(outstanding)).toString(),
      // A reversed bill has nothing left to collect or pay.
      outstandingMinor: left,
      status: reversed ? 'reversed' : left === '0' ? 'settled' : 'open',
    };
  }

  async list(tenant: TenantContext, q: BillsQueryDto) {
    const scope = await this.access.scope(tenant);
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { query, reversal } = this.select(db);
      const where: SQL[] = [];
      if (q.partyId) where.push(eq(acBill.partyId, q.partyId));
      if (q.direction) where.push(eq(acBill.direction, q.direction));
      const inBranch = branchCondition(acVoucher.branchId, q.branchId, scope);
      if (inBranch) where.push(inBranch);
      if (q.status === 'reversed') where.push(isNotNull(reversal.id));
      if (q.status === 'open')
        where.push(isNull(reversal.id), sql`${OUTSTANDING} > 0`);
      if (q.status === 'settled')
        where.push(isNull(reversal.id), sql`${OUTSTANDING} = 0`);
      const cond = where.length ? and(...where) : undefined;
      const rows = await query
        .where(cond)
        .orderBy(asc(acBill.dueDate), asc(acBill.createdAt), asc(acBill.id))
        .limit(limit)
        .offset(offset);
      const [agg] = await db
        .select({ total: count() })
        .from(acBill)
        .innerJoin(acVoucher, eq(acVoucher.id, acBill.voucherId))
        .leftJoin(reversal, eq(reversal.reversalOfId, acBill.voucherId))
        .where(cond);
      return {
        rows: rows.map((r) => this.shape(r)),
        total: Number(agg.total),
        limit,
        offset,
      };
    });
  }

  async findOne(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { query } = this.select(db);
      const [row] = await query.where(
        and(eq(acBill.id, id), scopeCondition(acVoucher.branchId, scope)),
      );
      return this.shape(assertFound(row, 'Bill'));
    });
  }
}
