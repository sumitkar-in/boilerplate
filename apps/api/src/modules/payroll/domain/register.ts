import { minorToDecimal } from '@boilerplate/contracts';

export type RegisterSlip = {
  employeeCode: string;
  employeeName: string;
  payableDays: number;
  unpaidDays: number;
  grossMinor: string;
  deductionsMinor: string;
  netMinor: string;
  employerMinor: string;
  lines: { componentCode: string; amountMinor: string }[];
};

/** The salary register: one row per person, one column per component paid in the run. */
export function registerRows(slips: RegisterSlip[], currency: string) {
  const codes = [
    ...new Set(slips.flatMap((s) => s.lines.map((l) => l.componentCode))),
  ];
  const money = (v: string | bigint) => minorToDecimal(v.toString(), currency);
  return [
    [
      'Employee Code',
      'Name',
      'Paid Days',
      'Unpaid Days',
      ...codes,
      'Gross',
      'Deductions',
      'Net',
      'Employer Cost',
    ],
    ...slips.map((s) => [
      s.employeeCode,
      s.employeeName,
      String(s.payableDays),
      String(s.unpaidDays),
      ...codes.map((code) =>
        money(
          s.lines
            .filter((l) => l.componentCode === code)
            .reduce((t, l) => t + BigInt(l.amountMinor), 0n),
        ),
      ),
      money(s.grossMinor),
      money(s.deductionsMinor),
      money(s.netMinor),
      money(s.employerMinor),
    ]),
  ];
}
