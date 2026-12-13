/** A bank ledger entry up to the report date. Amounts are debit minus credit. */
export interface BookEntry {
  voucherId: string;
  lineNo: number;
  amount: bigint;
  /** Part of the opening balance (or its reversal): the first statement's opening balance covers it. */
  opening: boolean;
  /** The statement line it is live-matched to, if that line is dated up to the report date. */
  matchedLineId: string | null;
}

export interface BankEntry {
  id: string;
  amount: bigint;
}

/**
 * Statement balance against book balance at a date: statement = book - uncleared book entries + statement
 * amounts not yet in the books. What is left over is the difference, which is zero when the books' opening
 * balance equals the first statement's and every match is sound.
 */
export function reconcile(
  statementOpening: bigint,
  lines: readonly BankEntry[],
  entries: readonly BookEntry[],
) {
  const statement = lines.reduce((s, l) => s + l.amount, statementOpening);
  const book = entries.reduce((s, e) => s + e.amount, 0n);
  const uncleared = entries.filter((e) => !e.opening && !e.matchedLineId);
  const inBooks = new Map<string, bigint>();
  for (const e of entries) {
    if (!e.matchedLineId) continue;
    inBooks.set(
      e.matchedLineId,
      (inBooks.get(e.matchedLineId) ?? 0n) + e.amount,
    );
  }
  const unbooked = lines
    .map((l) => ({ id: l.id, amount: l.amount - (inBooks.get(l.id) ?? 0n) }))
    .filter((l) => l.amount !== 0n);
  const unclearedTotal = uncleared.reduce((s, e) => s + e.amount, 0n);
  const unbookedTotal = unbooked.reduce((s, l) => s + l.amount, 0n);
  return {
    statement,
    book,
    uncleared,
    unclearedTotal,
    unbooked,
    unbookedTotal,
    difference: statement - (book - unclearedTotal + unbookedTotal),
  };
}
