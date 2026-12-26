type Values = { start: number; target: number; current: number };

/** How far from start to target, whichever way it counts, never past either end. */
export function percent({ start, target, current }: Values) {
  if (target === start) return current === target ? 100 : 0;
  const done = (current - start) / (target - start);
  return Math.round(Math.min(1, Math.max(0, done)) * 100);
}

/** A goal is as far along as its key results are on average; null when it has none. */
export const goalPercent = (results: Values[]) =>
  results.length
    ? Math.round(
        results.reduce((sum, r) => sum + percent(r), 0) / results.length,
      )
    : null;
