import { Injectable } from '@nestjs/common';
import type { VoucherListStatus } from '@boilerplate/contracts';
import { count, desc, sql, type SQL } from 'drizzle-orm';
import { permits } from '../../core/approvals';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { branchCondition } from './branch-scope';
import type { VoucherListQueryDto } from './dto/voucher-list-query.dto';
import { acVoucher } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';

export type VoucherListRow = {
  id: string;
  source: 'voucher' | 'draft';
  status: VoucherListStatus;
  voucherDate: string;
  number: string | null;
  reference: string | null;
  kind: string;
  narration: string | null;
  totalMinor: string;
  currency: string;
  branchId: string | null;
};

const escape = (term: string) => `%${term.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * Every voucher with its place in the workflow. A posted draft appears once, as its voucher: only drafts that
 * have not been posted are read from the drafts table.
 */
@Injectable()
export class VoucherListService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  async list(tenant: TenantContext, q: VoucherListQueryDto) {
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    const scope = await this.access.scope(tenant);
    const withDrafts = permits(tenant, 'accounting:voucher-drafts:read');
    const inVoucherBranch = branchCondition(
      acVoucher.branchId,
      q.branchId,
      scope,
    );
    const inDraftBranch = branchCondition(
      acVoucherDraft.branchId,
      q.branchId,
      scope,
    );

    const vouchers = sql`
      SELECT ${acVoucher.id} AS id, 'voucher' AS source,
             CASE WHEN EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucher.id})
                  THEN 'reversed' ELSE 'posted' END AS status,
             ${acVoucher.voucherDate} AS voucher_date, ${acVoucher.number} AS number,
             ${acVoucher.reference} AS reference, ${acVoucherType.kind} AS kind,
             ${acVoucher.narration} AS narration, ${acVoucher.totalMinor} AS total_minor,
             ${acVoucher.currency} AS currency, ${acVoucher.branchId} AS branch_id,
             ${acVoucher.createdAt} AS created_at
      FROM ${acVoucher}
      INNER JOIN ${acVoucherType} ON ${acVoucherType.id} = ${acVoucher.voucherTypeId}
      WHERE ${inVoucherBranch ?? sql`true`}`;
    const drafts = sql`
      SELECT ${acVoucherDraft.id}, 'draft', ${acVoucherDraft.status}, ${acVoucherDraft.voucherDate},
             NULL, ${acVoucherDraft.payload} ->> 'reference', ${acVoucherDraft.kind},
             ${acVoucherDraft.payload} ->> 'narration', ${acVoucherDraft.totalMinor},
             ${acVoucherDraft.currency}, ${acVoucherDraft.branchId}, ${acVoucherDraft.createdAt}
      FROM ${acVoucherDraft}
      WHERE ${acVoucherDraft.status} <> 'posted' AND ${inDraftBranch ?? sql`true`}`;
    const all = withDrafts ? sql`${vouchers} UNION ALL ${drafts}` : vouchers;

    const where: SQL[] = [];
    if (q.status) where.push(sql`status = ${q.status}`);
    if (q.kind) where.push(sql`kind = ${q.kind}`);
    if (q.from) where.push(sql`voucher_date >= ${q.from}`);
    if (q.to) where.push(sql`voucher_date <= ${q.to}`);
    if (q.search) {
      const term = escape(q.search);
      where.push(
        sql`(number ILIKE ${term} OR reference ILIKE ${term} OR narration ILIKE ${term})`,
      );
    }
    const filter = where.length
      ? sql`WHERE ${sql.join(where, sql` AND `)}`
      : sql``;

    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const listed = sql`(${all}) AS v ${filter}`;
      const [agg] = await db.select({ total: count() }).from(listed);
      const rows = await db
        .select({
          id: sql<string>`id`,
          source: sql<VoucherListRow['source']>`source`,
          status: sql<VoucherListStatus>`status`,
          voucherDate: sql<string>`voucher_date::text`,
          number: sql<string | null>`number`,
          reference: sql<string | null>`reference`,
          kind: sql<string>`kind`,
          narration: sql<string | null>`narration`,
          totalMinor: sql<string>`total_minor::text`,
          currency: sql<string>`currency`,
          branchId: sql<string | null>`branch_id`,
        })
        .from(listed)
        .orderBy(desc(sql`voucher_date`), desc(sql`created_at`), desc(sql`id`))
        .limit(limit)
        .offset(offset);
      return { rows, total: Number(agg.total), limit, offset };
    });
  }
}
