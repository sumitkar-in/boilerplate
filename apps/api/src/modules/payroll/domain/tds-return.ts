/** The twelve months of a tax year starting in `start`, then the three of one quarter. */
export function quarterMonths(
  year: number,
  start: number,
  quarter: number,
): string[] {
  return Array.from({ length: 3 }, (_, i) =>
    new Date(Date.UTC(year, start - 1 + (quarter - 1) * 3 + i, 1))
      .toISOString()
      .slice(0, 7),
  );
}

/** Months whose deposits do not come to what was withheld. */
export function unmatched(
  months: string[],
  withheld: ReadonlyMap<string, bigint>,
  deposited: ReadonlyMap<string, bigint>,
) {
  return months.flatMap((month) => {
    const tax = withheld.get(month) ?? 0n;
    const paid = deposited.get(month) ?? 0n;
    return tax === paid ? [] : [{ month, withheld: tax, deposited: paid }];
  });
}
