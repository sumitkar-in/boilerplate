const words = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[\p{L}]{3,}/gu) ?? []).filter(
      (w) => !['the', 'for', 'and', 'from', 'paid'].includes(w),
    ),
  );

/**
 * The account that past lines with the most words in common were booked to. Nothing when no past line shares a
 * word. `history` is newest first, so a tie goes to what was done last.
 */
export function fromHistory(
  text: string,
  history: ReadonlyArray<{ ledgerId: string; narration: string }>,
): string | null {
  const wanted = words(text);
  const score = new Map<string, number>();
  for (const line of history) {
    const shared = [...words(line.narration)].filter((w) => wanted.has(w));
    if (shared.length)
      score.set(line.ledgerId, (score.get(line.ledgerId) ?? 0) + shared.length);
  }
  let best: string | null = null;
  for (const [id, n] of score)
    if (best === null || n > score.get(best)!) best = id;
  return best;
}

export const ledgerSchema = (names: readonly string[]) => ({
  type: 'object',
  properties: { account: { type: 'string', enum: [...names] } },
  required: ['account'],
});

/** The ledger the model named; nothing when it named none of them. */
export function pickedLedger(
  answer: string,
  ledgers: ReadonlyArray<{ id: string; name: string }>,
): string | null {
  try {
    const { account } = JSON.parse(answer) as { account?: unknown };
    return ledgers.find((l) => l.name === account)?.id ?? null;
  } catch {
    return null;
  }
}
