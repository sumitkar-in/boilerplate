import { BadRequestException, Injectable } from '@nestjs/common';
import type { ReceiptMatch, RegisterSide } from '@boilerplate/contracts';
import { sql, type SQL } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, type BranchScope } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assertRange, ReportRangeError } from './domain/reports';
import { BRANCH_NONE } from './dto/branch-filter';
import type { RegisterQueryDto } from './dto/register-query.dto';
import { ReceiptMatchRegistry } from './register-match.registry';
import { registerRows } from './registers.query';
import { GST_RETURN_RULES, type GstReturnData } from './rules/returns/gstr';

export const REGISTER_AMOUNTS = [
  'value',
  'cgst',
  'sgst',
  'igst',
  'cess',
  'otherTax',
  'total',
  'paid',
  'outstanding',
] as const;
type Amount = (typeof REGISTER_AMOUNTS)[number];

export type RegisterRow = Record<Amount, string | null> & {
  id: string;
  sourceId: string;
  date: string;
  number: string;
  documentNo: string;
  reference: string | null;
  kind: string;
  partyId: string | null;
  partyName: string | null;
  buyerGstin: string | null;
  placeOfSupply: string | null;
  reverseCharge: boolean;
  currency: string;
  itc: string | null;
  status: 'posted' | 'reversed' | 'reversal';
  dueDate: string | null;
  originalNumber: string | null;
  reason: string | null;
};

/** The sales and purchase registers: a page of documents, with totals over everything the filter matches. */
@Injectable()
export class RegistersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly matches: ReceiptMatchRegistry,
  ) {}

  async list(tenant: TenantContext, side: RegisterSide, q: RegisterQueryDto) {
    try {
      assertRange(q.from, q.to);
    } catch (e) {
      if (e instanceof ReportRangeError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const rowsSql = registerRows({
      side,
      from: q.from,
      to: q.to,
      partyId: q.partyId,
      search: q.search,
      notesOnly: q.notesOnly === 'true',
      branch: branchFilter(await this.access.scope(tenant), q.branchId),
      // A new set of return rules adds component codes; it does not move an old code to another head.
      heads: GST_RETURN_RULES.resolve<GstReturnData>(
        'accounting.gst.returns',
        q.to ?? new Date().toISOString().slice(0, 10),
      ).data.heads,
    });
    const limit = q.limit ?? 50;
    const offset = q.offset ?? 0;
    const { rows, sums } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const page = await db.execute<RegisterRow>(
          sql`SELECT * FROM (${rowsSql}) r ORDER BY r."date", r."number", r."id" LIMIT ${limit} OFFSET ${offset}`,
        );
        const totals = sql.join(
          REGISTER_AMOUNTS.map(
            (a) =>
              sql`COALESCE(sum(r.${sql.identifier(a)}), 0)::text AS ${sql.identifier(a)}`,
          ),
          sql`, `,
        );
        const summed = await db.execute<Record<string, string | number>>(
          sql`SELECT count(*)::int AS "count", ${totals} FROM (${rowsSql}) r`,
        );
        return { rows: page.rows, sums: summed.rows[0] };
      },
    );
    const matched =
      side === 'purchase'
        ? await this.matches.matches(
            tenant,
            rows.map((r) => r.sourceId),
          )
        : new Map<string, ReceiptMatch>();
    const { count, ...totals } = sums;
    return {
      rows: rows.map((r) => ({
        ...r,
        receipt: matched.get(r.sourceId) ?? null,
      })),
      total: Number(count),
      limit,
      offset,
      totals: totals as Record<Amount, string>,
    };
  }
}

function branchFilter(
  scope: BranchScope,
  branchId: string | undefined,
): SQL | undefined {
  const where: SQL[] = [];
  if (branchId === BRANCH_NONE) where.push(sql`v.branch_id IS NULL`);
  else if (branchId) where.push(sql`v.branch_id = ${branchId}::uuid`);
  // The same rule as `scopeCondition`: a restricted user sees only their own branches' vouchers.
  if (scope)
    where.push(
      scope.length
        ? sql`v.branch_id IN (${sql.join(
            scope.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})`
        : sql`false`,
    );
  return where.length ? sql.join(where, sql` AND `) : undefined;
}
