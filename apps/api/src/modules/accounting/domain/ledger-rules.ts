/** What a ledger's own settings refuse on a new voucher. Pure, so every rule is tested without a database. */
export interface LedgerControls {
  id: string;
  name: string;
  isActive: boolean;
  requiresCostCentre: boolean;
  requiresBranch: boolean;
}

export function ledgerRefusal(
  ledgers: LedgerControls[],
  lines: ReadonlyArray<{
    ledgerId: string;
    costCentres?: readonly unknown[];
  }>,
  branchId: string | null | undefined,
): string | null {
  for (const l of ledgers) {
    if (!l.isActive) return `${l.name} is inactive and takes no new entries`;
    if (l.requiresBranch && !branchId) return `${l.name} needs a branch`;
    if (
      l.requiresCostCentre &&
      lines.some((x) => x.ledgerId === l.id && !x.costCentres?.length)
    )
      return `${l.name} needs a cost centre on every line`;
  }
  return null;
}
