/** How far from the start to the target, 0 to 100. A target below the start counts downwards. */
export function progressPercent(
  start: number,
  target: number,
  current: number,
): number {
  if (target === start) return current >= target ? 100 : 0;
  const done = (current - start) / (target - start);
  return Math.round(Math.min(1, Math.max(0, done)) * 100);
}
