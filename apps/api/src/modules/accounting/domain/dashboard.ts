const MONTHS_A_YEAR = 12;
const day = (d: Date) => d.toISOString().slice(0, 10);

/** The range of the same length that ends the day before this one starts. */
export function previousPeriod(from: string, to: string) {
  const start = Date.parse(from);
  const length = Date.parse(to) - start;
  const end = new Date(start - 86_400_000);
  return { from: day(new Date(end.getTime() - length)), to: day(end) };
}

/** The calendar months a range touches, each clipped to it; only the latest twelve. */
export function monthsOf(from: string, to: string) {
  const months: Array<{ month: string; from: string; to: string }> = [];
  let [year, month] = to.slice(0, 7).split('-').map(Number);
  for (let i = 0; i < MONTHS_A_YEAR; i += 1) {
    const first = day(new Date(Date.UTC(year, month - 1, 1)));
    const last = day(new Date(Date.UTC(year, month, 0)));
    if (last < from) break;
    months.unshift({
      month: first.slice(0, 7),
      from: first < from ? from : first,
      to: last > to ? to : last,
    });
    month -= 1;
    if (!month) [year, month] = [year - 1, MONTHS_A_YEAR];
  }
  return months;
}
