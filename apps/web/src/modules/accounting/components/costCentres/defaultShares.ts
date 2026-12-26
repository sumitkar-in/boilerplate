import type { EntryRow } from "../voucher/voucherLines";

/**
 * Gives a row its ledger's default cost centre when the ledger is chosen, and keeps that single share equal to
 * the amount while the user has not split it otherwise.
 */
export function withDefaultShares(
  next: EntryRow[],
  previous: EntryRow[],
  defaultFor: (ledgerId: string) => string | undefined,
): EntryRow[] {
  return next.map((row) => {
    const centre = defaultFor(row.ledgerId);
    if (!centre) return row;
    const was = previous.find((r) => r.key === row.key);
    const shares = row.costCentres ?? [];
    const untouched =
      shares.length === 0 ||
      (shares.length === 1 && shares[0].minor === (was?.amountMinor || "0"));
    const chosen = was?.ledgerId !== row.ledgerId;
    const follows = shares.length === 1 && was?.amountMinor !== row.amountMinor;
    if (!untouched || !(chosen || follows)) return row;
    return {
      ...row,
      costCentres: [
        {
          costCentreId: chosen ? centre : shares[0].costCentreId,
          minor: row.amountMinor || "0",
        },
      ],
    };
  });
}
