import { sql, type SQL } from 'drizzle-orm';
import type { BranchScope } from '../../core/org';
import { BRANCH_NONE } from './dto/branch-filter';

/** The branch filter for report SQL, on a voucher aliased `v`, narrowed by the user's scope. */
export function voucherBranchFilter(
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
