export type BreakdownSlip = {
  inputs: unknown;
  grossMinor: string | bigint;
  deductionsMinor: string | bigint;
  netMinor: string | bigint;
  employerMinor: string | bigint;
};

/** Totals by the department or branch each person was in when their payslip was worked out. */
export function breakdown(
  slips: BreakdownSlip[],
  by: 'departmentId' | 'branchId',
) {
  const totals = new Map<
    string | null,
    {
      people: number;
      gross: bigint;
      deductions: bigint;
      net: bigint;
      employer: bigint;
    }
  >();
  for (const slip of slips) {
    const key =
      (slip.inputs as Record<string, string | null> | null)?.[by] ?? null;
    const row = totals.get(key) ?? {
      people: 0,
      gross: 0n,
      deductions: 0n,
      net: 0n,
      employer: 0n,
    };
    row.people += 1;
    row.gross += BigInt(slip.grossMinor);
    row.deductions += BigInt(slip.deductionsMinor);
    row.net += BigInt(slip.netMinor);
    row.employer += BigInt(slip.employerMinor);
    totals.set(key, row);
  }
  return [...totals].map(([id, t]) => ({
    id,
    people: t.people,
    grossMinor: t.gross.toString(),
    deductionsMinor: t.deductions.toString(),
    netMinor: t.net.toString(),
    employerMinor: t.employer.toString(),
  }));
}
