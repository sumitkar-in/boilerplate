/**
 * Fractional ranks for drag-and-drop ordering (kanban stages, deal cards):
 * insert between two neighbours by storing one new string, no renumbering.
 * Ranks compare with plain string comparison (use `COLLATE "C"` in SQL).
 */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = DIGITS.length;

const digitOf = (c: string): number => {
  const i = DIGITS.indexOf(c);
  if (i < 0) throw new Error(`Invalid rank character: ${c}`);
  return i;
};

function midpoint(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? DIGITS[0]) === b[n] && n < b.length) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? digitOf(a[0]) : 0;
  const db = b !== null ? digitOf(b[0]) : BASE;
  if (db - da > 1) return DIGITS[Math.round((da + db) / 2)];
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return DIGITS[da] + midpoint(a.slice(1), null);
}

/** Rank strictly between `prev` and `next` (null = open end). */
export function rankBetween(prev: string | null, next: string | null): string {
  if (prev !== null && next !== null && prev >= next) {
    throw new Error(
      `rankBetween requires prev < next (got "${prev}" >= "${next}")`,
    );
  }
  for (const r of [prev, next]) {
    if (
      r !== null &&
      (r === '' ||
        r.endsWith(DIGITS[0]) ||
        [...r].some((c) => !DIGITS.includes(c)))
    ) {
      throw new Error(`Invalid rank: "${r}"`);
    }
  }
  return midpoint(prev ?? '', next);
}

export const firstRank = (): string => rankBetween(null, null);
