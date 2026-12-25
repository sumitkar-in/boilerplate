const DAY = 24 * 60;

/** "22:30" as minutes from midnight; NaN when it is not a time. */
export function toMinutes(text: string): number {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN;
}

export const toClock = (minutes: number): string =>
  `${String(Math.floor((minutes % DAY) / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Segments from typed times; an end at or before its start is the next day. */
export function toSegments(pairs: [string, string][]) {
  let previous = 0;
  return pairs
    .filter(([from, to]) => from || to)
    .map(([from, to]) => {
      let start = toMinutes(from);
      if (start < previous) start += DAY;
      let end = toMinutes(to);
      while (end <= start) end += DAY;
      previous = end;
      return { start, end };
    });
}

/** A typed date and clock time on this device as an instant; an out at or before the in is the next day. */
export function toInstant(date: unknown, time: unknown, after?: unknown) {
  if (!date || !time) return undefined;
  const at = new Date(`${String(date)}T${String(time).padStart(5, "0")}`);
  if (after && toMinutes(String(time)) <= toMinutes(String(after)))
    at.setDate(at.getDate() + 1);
  return at.toISOString();
}
