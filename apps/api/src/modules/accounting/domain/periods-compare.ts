/** The range of the same length that ends the day before `from`. Dates are YYYY-MM-DD, both ends included. */
export function previousPeriod(from: string, to: string) {
  const day = 86_400_000;
  const start = Date.parse(`${from}T00:00:00Z`);
  const length = Date.parse(`${to}T00:00:00Z`) - start;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { from: iso(start - day - length), to: iso(start - day) };
}
