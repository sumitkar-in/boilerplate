import type { BranchScope } from '../../core/org';
import { and, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { BRANCH_NONE } from './dto/branch-filter';

/**
 * Keeps only the vouchers of the branches a user is limited to (ADR 0092). Undefined means unrestricted. A voucher
 * without a branch is outside any restricted user's scope, because it matches no branch in the list.
 */
export function scopeCondition(
  column: AnyPgColumn,
  scope: BranchScope = null,
): SQL | undefined {
  return scope === null ? undefined : inArray(column, [...scope]);
}

/**
 * The condition that keeps one branch's vouchers (or those without a branch), for a column that holds a voucher's
 * branch id, narrowed by the user's scope. Undefined means all branches the user may see. A voucher has exactly one
 * branch, so each branch's books balance on their own and "none" plus every branch equals the whole.
 */
export function branchCondition(
  column: AnyPgColumn,
  branchId?: string,
  scope: BranchScope = null,
): SQL | undefined {
  const requested = !branchId
    ? undefined
    : branchId === BRANCH_NONE
      ? isNull(column)
      : eq(column, branchId);
  return and(requested, scopeCondition(column, scope));
}

/** The same condition for a table that only holds a voucher id (a bill): it takes the branch of the voucher. */
export function voucherBranchCondition(
  voucherId: AnyPgColumn,
  branchId?: string,
  scope: BranchScope = null,
): SQL | undefined {
  const requested = !branchId
    ? undefined
    : branchId === BRANCH_NONE
      ? sql`EXISTS (SELECT 1 FROM ac_vouchers bv WHERE bv.id = ${voucherId} AND bv.branch_id IS NULL)`
      : sql`EXISTS (SELECT 1 FROM ac_vouchers bv WHERE bv.id = ${voucherId} AND bv.branch_id = ${branchId})`;
  const limited =
    scope === null
      ? undefined
      : sql`EXISTS (SELECT 1 FROM ac_vouchers sv WHERE sv.id = ${voucherId} AND sv.branch_id IN (${sql.join(
          scope.map((id) => sql`${id}::uuid`),
          sql`, `,
        )}))`;
  return and(requested, limited);
}
