const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** The fiscal years from the one holding `from` to the one holding `to`, newest first. */
export function fiscalYears(from: string, to: string, startMonth: number) {
  const startYear = (date: string) => {
    const [y, m] = date.split('-').map(Number);
    return m >= startMonth ? y : y - 1;
  };
  const years: Array<{ start: string; end: string }> = [];
  for (let y = startYear(to); y >= startYear(from); y -= 1)
    years.push({
      start: iso(y, startMonth - 1, 1),
      end: iso(y + 1, startMonth - 1, 0),
    });
  return years;
}
