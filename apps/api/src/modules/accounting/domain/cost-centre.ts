import type { AccountNature } from '@boilerplate/contracts';
import { VoucherRuleError } from './voucher';

/** Natures that may carry a cost centre until the tenant says otherwise. */
export const DEFAULT_COST_CENTRE_NATURES: readonly AccountNature[] = [
  'income',
  'expense',
];
export const MAX_ALLOCATIONS_PER_LINE = 50;
export const COST_CENTRE_CODE_MAX = 64;
export const COST_CENTRE_NAME_MAX = 255;

export interface CostCentreShare {
  costCentreId: string;
  minor: bigint;
}

/** A line's split: each share positive, each centre once, and together exactly the line's amount. */
export function assertAllocations(
  lineNo: number,
  lineMinor: bigint,
  shares: readonly CostCentreShare[],
): void {
  if (shares.length > MAX_ALLOCATIONS_PER_LINE) {
    throw new VoucherRuleError(
      `Line ${lineNo}: at most ${MAX_ALLOCATIONS_PER_LINE} cost centres`,
    );
  }
  if (new Set(shares.map((s) => s.costCentreId)).size !== shares.length) {
    throw new VoucherRuleError(`Line ${lineNo}: a cost centre is named twice`);
  }
  if (shares.some((s) => s.minor <= 0n)) {
    throw new VoucherRuleError(
      `Line ${lineNo}: each cost centre amount must be greater than zero`,
    );
  }
  const total = shares.reduce((sum, s) => sum + s.minor, 0n);
  if (total !== lineMinor) {
    throw new VoucherRuleError(
      `Line ${lineNo}: cost centre amounts (${total}) must add up to the line amount (${lineMinor})`,
    );
  }
}

/** A centre and everything beneath it, so a report on a parent includes its children. */
export function withDescendants(
  rootId: string,
  centres: ReadonlyArray<{ id: string; parentId: string | null }>,
): string[] {
  const found = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of centres) {
      if (c.parentId && found.has(c.parentId) && !found.has(c.id)) {
        found.add(c.id);
        grew = true;
      }
    }
  }
  return [...found];
}
