const DAY_MS = 86_400_000;
const iso = (at: number) => new Date(at).toISOString().slice(0, 10);

/** The seven dates of the week `offset` weeks from this one, starting Monday. */
export function weekDates(offset: number, now = new Date()): string[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
  return Array.from({ length: 7 }, (_, i) =>
    iso(monday + (offset * 7 + i) * DAY_MS),
  );
}
