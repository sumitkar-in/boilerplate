const BASIS_POINTS = 10_000n;

/** The provision a set of ageing buckets calls for, rounded half up once, on the total. */
export function requiredProvision(
  bucketsMinor: bigint[],
  ratesBp: number[],
): bigint {
  const weighted = bucketsMinor.reduce(
    (sum, amount, i) => sum + amount * BigInt(ratesBp[i] ?? 0),
    0n,
  );
  return (weighted + BASIS_POINTS / 2n) / BASIS_POINTS;
}

/**
 * A party's buckets less what it has paid without saying for which bill. The oldest debt is taken to be paid first,
 * so money already received is not provided for.
 */
export function lessOnAccount(
  bucketsMinor: readonly bigint[],
  onAccountMinor: bigint,
): bigint[] {
  let left = onAccountMinor > 0n ? onAccountMinor : 0n;
  return [...bucketsMinor]
    .reverse()
    .map((b) => {
      const used = left < b ? left : b;
      left -= used;
      return b - used;
    })
    .reverse();
}

/** The stages a bill has reached and not yet been reminded for, given how many days it is overdue. */
export function dueStages(
  stages: number[],
  overdueDays: number,
  sent: ReadonlySet<number>,
): number[] {
  const reached = stages.filter((s) => s <= overdueDays);
  // Only a new highest stage calls for a mail; earlier ones it passed are marked along with it.
  if (!reached.length || sent.has(Math.max(...reached))) return [];
  return reached.filter((s) => !sent.has(s));
}
