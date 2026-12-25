const DAY_MS = 86_400_000;

export const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** First and last day of a run of whole months, `offset` months from this one. */
export function monthRange(offset: number, months = 1) {
  const now = new Date();
  const first = new Date(
    Date.UTC(now.getFullYear(), now.getMonth() + offset, 1),
  );
  const last = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + months, 0),
  );
  return { from: isoDay(first), to: isoDay(last), first };
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** The first and last day a task covers; a single date covers one day. */
export function span(item: {
  startDate: string | null;
  dueDate: string | null;
}) {
  const start = item.startDate ?? item.dueDate;
  const end = item.dueDate ?? item.startDate;
  return start && end
    ? { start: start.slice(0, 10), end: end.slice(0, 10) }
    : null;
}
