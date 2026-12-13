/** The branches a user may use: null means every branch (ADR 0092). */
export type BranchScope = readonly string[] | null;

/**
 * A user is limited to their assigned branches only when they have some and do not hold the bypass permission.
 * Having none means unrestricted, so tenants and users that predate branch access behave as before.
 */
export function resolveScope(
  bypass: boolean,
  assigned: readonly string[],
): BranchScope {
  if (bypass || assigned.length === 0) return null;
  return [...new Set(assigned)];
}

/** Whether a voucher in `branchId` (or in none) is visible to a user with this scope. */
export function inScope(
  scope: BranchScope,
  branchId: string | null | undefined,
): boolean {
  if (scope === null) return true;
  return branchId != null && scope.includes(branchId);
}
