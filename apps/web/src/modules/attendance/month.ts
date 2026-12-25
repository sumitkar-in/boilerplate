const iso = (at: number) => new Date(at).toISOString().slice(0, 10);

/** First and last date of the month `offset` months from this one. */
export function monthRange(offset: number, now = new Date()) {
  const first = Date.UTC(now.getFullYear(), now.getMonth() + offset, 1);
  const last = Date.UTC(now.getFullYear(), now.getMonth() + offset + 1, 0);
  const label = new Date(first).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return { from: iso(first), to: iso(last), label };
}
