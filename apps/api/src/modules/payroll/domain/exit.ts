/** Whole years of service, and the years an amount is worked on once a long enough part-year counts as one. */
export function serviceYears(
  joinedOn: string,
  leftOn: string,
  roundUpAfterMonths: number,
) {
  const from = new Date(`${joinedOn}T00:00:00Z`);
  // The last day of work is served in full.
  const to = new Date(Date.parse(`${leftOn}T00:00:00Z`) + 86_400_000);
  let months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  const completed = Math.floor(months / 12);
  const counted = completed + (months % 12 > roundUpAfterMonths ? 1 : 0);
  return { completed, counted };
}
