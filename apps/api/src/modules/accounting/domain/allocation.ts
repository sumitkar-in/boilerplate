/** A broken allocation rule; the service maps it to 409 (the books say no) or 400. */
export class AllocationRuleError extends Error {}

export interface OpenBill {
  id: string;
  /** Still to collect or pay: amount minus net allocations. Positive. */
  outstanding: bigint;
}

export interface Allocation {
  billId: string;
  amount: bigint;
}

/**
 * Fills the oldest bills first. The caller passes the bills already ordered (due date, bill date, id); each takes
 * the smaller of what is left of the settlement and what is outstanding on it. No division, so it is exact by
 * construction: the total allocated is the smaller of the unapplied amount and the total outstanding, and
 * whatever is left stays on account.
 */
export function fifoAllocate(
  unapplied: bigint,
  bills: readonly OpenBill[],
): { allocations: Allocation[]; remainder: bigint } {
  if (unapplied < 0n) throw new AllocationRuleError('Nothing to allocate');
  let left = unapplied;
  const allocations: Allocation[] = [];
  for (const b of bills) {
    if (left === 0n) break;
    if (b.outstanding <= 0n) continue;
    const take = left < b.outstanding ? left : b.outstanding;
    allocations.push({ billId: b.id, amount: take });
    left -= take;
  }
  return { allocations, remainder: left };
}

/** A manual allocation must be positive and fit both the bill and the settlement line. */
export function assertFits(
  amount: bigint,
  billOutstanding: bigint,
  lineUnapplied: bigint,
): void {
  if (amount <= 0n) {
    throw new AllocationRuleError('The amount must be greater than zero');
  }
  if (amount > billOutstanding) {
    throw new AllocationRuleError(
      'The amount exceeds what is outstanding on the bill',
    );
  }
  if (amount > lineUnapplied) {
    throw new AllocationRuleError(
      'The amount exceeds the unapplied amount of the settlement line',
    );
  }
}

/** The allocation date is derived: the later of the bill date and the settlement date (plain YYYY-MM-DD). */
export const allocationDate = (
  billDate: string,
  settlementDate: string,
): string => (billDate > settlementDate ? billDate : settlementDate);

export type AllocationRow = {
  id: string;
  reversalOfId: string | null;
  createdAt: Date;
};

/**
 * The allocations a user can see and undo: the originals, each with the time it was undone (null while it
 * stands). A reversal row is the mirror that undoes one original; it is not listed on its own.
 */
export function withReversals<T extends AllocationRow>(
  rows: readonly T[],
): Array<T & { reversedAt: Date | null; undoable: boolean }> {
  const undoneAt = new Map<string, Date>();
  for (const r of rows) {
    if (r.reversalOfId) undoneAt.set(r.reversalOfId, r.createdAt);
  }
  return rows
    .filter((r) => !r.reversalOfId)
    .map((r) => {
      const reversedAt = undoneAt.get(r.id) ?? null;
      return { ...r, reversedAt, undoable: reversedAt === null };
    });
}
