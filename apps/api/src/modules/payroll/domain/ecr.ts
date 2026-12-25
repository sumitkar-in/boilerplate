/**
 * The provident fund monthly return as a text file: one line a member, no header, amounts in whole rupees.
 * The layout follows published descriptions of EPFO's ECR; it is unverified until a file passes the portal.
 */
export const ECR_SEPARATOR = '#~#';

export interface EcrMember {
  uan: string;
  name: string;
  grossMinor: bigint;
  epfWageMinor: bigint;
  epsWageMinor: bigint;
  edliWageMinor: bigint;
  employeeMinor: bigint;
  pensionMinor: bigint;
  employerMinor: bigint;
  /** Days with no wage. */
  ncpDays: number;
}

const rupees = (minor: bigint) => String((minor + 50n) / 100n);

/** A contribution is paid money: rounding it here would make the file disagree with the payslip. */
function whole(minor: bigint, name: string) {
  if (minor % 100n !== 0n)
    throw new Error(
      `${name} has a contribution that is not in whole rupees: correct the month first`,
    );
  return String(minor / 100n);
}

export function ecrLines(members: EcrMember[]): string {
  return members
    .map((m) =>
      [
        m.uan,
        m.name.replace(/[#~\r\n]+/g, ' ').trim(),
        rupees(m.grossMinor),
        rupees(m.epfWageMinor),
        rupees(m.epsWageMinor),
        rupees(m.edliWageMinor),
        whole(m.employeeMinor, m.name),
        whole(m.pensionMinor, m.name),
        whole(m.employerMinor, m.name),
        String(Math.ceil(m.ncpDays)),
        // Refund of advances: advances from the fund are not paid through payroll.
        '0',
      ].join(ECR_SEPARATOR),
    )
    .join('\r\n');
}
