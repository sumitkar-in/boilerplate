type Stint = { joinedOn: string; leftOn: string | null };

/** Days outside employment are not part of anyone's month. Someone with no record of stints counts throughout. */
export function employedOnly<
  R extends { employeeId: string; workDate: string },
>(rows: R[], employment: ReadonlyMap<string, Stint[]>): R[] {
  return rows.filter(
    (r) =>
      employment
        .get(r.employeeId)
        ?.some(
          (s) =>
            s.joinedOn <= r.workDate && (!s.leftOn || r.workDate <= s.leftOn),
        ) ?? true,
  );
}
