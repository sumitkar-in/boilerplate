export type SuggestLine = { id: string; date: string; amount: bigint };
export type SuggestEntry = {
  voucherId: string;
  lineNo: number;
  date: string;
  amount: bigint;
};

const DAY_MS = 86_400_000;

/**
 * Pairs statement lines with book entries of the same amount no more than `days` apart. A pair is `sure` only when
 * neither side has any other possible partner; everything else is left for a person to choose between.
 */
export function suggestMatches<E extends SuggestEntry>(
  lines: readonly SuggestLine[],
  entries: readonly E[],
  days: number,
) {
  const near = (l: SuggestLine, e: SuggestEntry) =>
    l.amount === e.amount &&
    Math.abs(Date.parse(l.date) - Date.parse(e.date)) <= days * DAY_MS;
  return lines.flatMap((line) => {
    const found = entries.filter((e) => near(line, e));
    if (!found.length) return [];
    const sure =
      found.length === 1 && lines.filter((l) => near(l, found[0])).length === 1;
    return [{ lineId: line.id, sure, entries: found }];
  });
}
