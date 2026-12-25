/** Whole years of service, and the years an amount is worked on once a long enough part-year counts as one. */
export function serviceYears(
  joinedOn: string,
  leftOn: string,
  roundUpAfterMonths: number,
) {
  // The last day of work is served in full.
  const end = Date.parse(`${leftOn}T00:00:00Z`) + 86_400_000;
  const [y, m, d] = joinedOn.split('-').map(Number);
  const after = (months: number) => Date.UTC(y, m - 1 + months, d);
  let completed = 0;
  while (after((completed + 1) * 12) <= end) completed += 1;
  // "In excess of" the months set: a day past them is enough.
  const counted =
    completed + (end > after(completed * 12 + roundUpAfterMonths) ? 1 : 0);
  return { completed, counted };
}
