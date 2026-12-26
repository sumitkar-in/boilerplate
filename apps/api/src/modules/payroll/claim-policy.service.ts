import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, count, eq, gte, inArray, lte, sql, sum } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { overLimit } from './domain/claim-limit';
import type { CategoryDto, ClaimReportDto } from './dto/claim.dto';
import { prClaim, prClaimCategory } from './entities/claim';

/** A claim counts against its limit until it is rejected or withdrawn. */
const COUNTED = ['pending', 'approved', 'paid'];

const REASONS = {
  CURRENCY: 'The category limit is in another currency than your pay',
  CLAIM: 'This is more than one claim under this category may be',
  MONTH: 'This would pass the monthly limit of this category',
};

const toMinor = (v: string | null | undefined) =>
  v === undefined ? undefined : v === null ? null : BigInt(v);

const out = (row: typeof prClaimCategory.$inferSelect) => ({
  ...row,
  maxClaimMinor: row.maxClaimMinor?.toString() ?? null,
  monthlyLimitMinor: row.monthlyLimitMinor?.toString() ?? null,
});

/** The categories, what may be claimed under each, and what has been. */
@Injectable()
export class ClaimPolicyService {
  constructor(private readonly tenantDb: TenantDbService) {}

  async categories(tenant: TenantContext, activeOnly = false) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prClaimCategory)
        .where(activeOnly ? eq(prClaimCategory.isActive, true) : undefined)
        .orderBy(asc(prClaimCategory.name)),
    );
    return rows.map(out);
  }

  async saveCategory(tenant: TenantContext, dto: CategoryDto, id?: string) {
    if ((dto.maxClaimMinor || dto.monthlyLimitMinor) && !dto.limitCurrency)
      throw new BadRequestException('Say which currency the limit is in');
    const values = {
      ...dto,
      maxClaimMinor: toMinor(dto.maxClaimMinor),
      monthlyLimitMinor: toMinor(dto.monthlyLimitMinor),
    };
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      id
        ? db
            .update(prClaimCategory)
            .set(values)
            .where(eq(prClaimCategory.id, id))
            .returning()
        : db.insert(prClaimCategory).values(values).returning(),
    );
    return out(assertFound(row, 'Category'));
  }

  /** Inside the claim's transaction: two claims sent together cannot both fit under the month's limit. */
  async assertWithinLimits(
    tx: NodePgDatabase,
    claim: {
      employeeId: string;
      categoryId: string;
      amountMinor: bigint;
      currency: string;
      claimMonth: string;
    },
  ) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(current_schema() || ':claim:' || ${claim.employeeId}))`,
    );
    const [category] = await tx
      .select()
      .from(prClaimCategory)
      .where(eq(prClaimCategory.id, claim.categoryId));
    const [used] = await tx
      .select({ total: sum(prClaim.amountMinor) })
      .from(prClaim)
      .where(
        and(
          eq(prClaim.employeeId, claim.employeeId),
          eq(prClaim.categoryId, claim.categoryId),
          eq(prClaim.claimMonth, claim.claimMonth),
          eq(prClaim.currency, claim.currency),
          inArray(prClaim.status, COUNTED),
        ),
      );
    const over = overLimit(assertFound(category, 'Category'), {
      ...claim,
      usedMinor: BigInt(used.total ?? 0),
    });
    if (over) throw new BadRequestException(REASONS[over]);
  }

  /** Reimbursement claims of a span of months, by category, status and currency. */
  report(tenant: TenantContext, q: ClaimReportDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({
          category: prClaimCategory.name,
          status: prClaim.status,
          currency: prClaim.currency,
          claims: count(),
          totalMinor: sum(prClaim.amountMinor),
        })
        .from(prClaim)
        .innerJoin(prClaimCategory, eq(prClaimCategory.id, prClaim.categoryId))
        .where(
          and(gte(prClaim.claimMonth, q.from), lte(prClaim.claimMonth, q.to)),
        )
        .groupBy(prClaimCategory.name, prClaim.status, prClaim.currency)
        .orderBy(asc(prClaimCategory.name), asc(prClaim.status));
      return rows.map((r) => ({ ...r, totalMinor: r.totalMinor ?? '0' }));
    });
  }
}
