/**
 * A moment as YYYY-MM-DD on the user's own clock. `toISOString()` gives the UTC day, which is yesterday
 * for the first hours of the morning east of Greenwich.
 */
export function localDay(at: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}
