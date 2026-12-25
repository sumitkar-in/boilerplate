/** The main company, where companies are told apart. */
export const MAIN_COMPANY = 'main';
export const COMPANY_PARAM =
  /^(main|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

export const companyKey = (row: { entityId?: string | null }) =>
  row.entityId ?? MAIN_COMPANY;

/** Payslip files: one company to a file, since a file has one letterhead. */
export function payslipParts<T extends { entityId?: string | null }>(
  slips: T[],
  size: number,
): T[][] {
  const by = new Map<string, T[]>();
  for (const s of slips)
    by.set(companyKey(s), [...(by.get(companyKey(s)) ?? []), s]);
  return [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([, own]) =>
      Array.from({ length: Math.ceil(own.length / size) }, (_, i) =>
        own.slice(i * size, (i + 1) * size),
      ),
    );
}
