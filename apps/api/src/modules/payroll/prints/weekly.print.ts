import type { PdfDocument } from '../../../core/pdf';

export interface WageSlipPrint {
  employeeName: string;
  fromDate: string;
  toDate: string;
  days: string;
  currency: string;
  earnedMinor: string;
  amountMinor: string;
}

/** A week's wage slip: what was earned, what was handed over and what waits for the month's pay. */
export function wageSlipPdf(p: WageSlipPrint, locale: string): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: p.currency } });
  const held = (BigInt(p.earnedMinor) - BigInt(p.amountMinor)).toString();
  return {
    title: 'Wage slip',
    subtitle: `${p.employeeName}, ${p.fromDate} to ${p.toDate}`,
    locale,
    size: 'A4',
    fileName: `wage-slip-${p.fromDate}`,
    footerNote:
      "Paid on account. Deductions and any balance are settled in the month's payslip.",
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'Employee', value: p.employeeName },
          { label: 'Days covered', value: `${p.fromDate} to ${p.toDate}` },
          { label: 'Days paid for', value: p.days },
          { label: 'Earned', value: m(p.earnedMinor) },
          { label: 'Paid on account', value: m(p.amountMinor) },
          { label: 'Kept for the month, before deductions', value: m(held) },
        ],
      },
    ],
  };
}
