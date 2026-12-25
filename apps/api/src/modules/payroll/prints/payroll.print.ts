import type { PdfDocument } from '../../../core/pdf';

export interface PayslipPrint {
  month: string;
  currency: string;
  employeeCode: string;
  employeeName: string;
  activeDays: number;
  payableDays: number;
  unpaidDays: number;
  grossMinor: string;
  deductionsMinor: string;
  netMinor: string;
  lines: Array<{
    componentCode: string;
    componentName: string;
    kind: string;
    amountMinor: string;
  }>;
}

/** A payslip: who and which month, earnings and deductions side by side, then the net. Employer cost is not shown to the employee. */
export function payslipPdf(p: PayslipPrint, locale: string): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: p.currency } });
  const part = (kind: string) =>
    p.lines
      .filter((l) => l.kind === kind && BigInt(l.amountMinor) > 0n)
      .map((l) => ({ name: l.componentName, amount: m(l.amountMinor) }));
  const columns = [
    { key: 'name', header: 'Component', weight: 4 },
    { key: 'amount', header: 'Amount', weight: 2, align: 'right' as const },
  ];
  return {
    title: `Payslip ${p.month}`,
    subtitle: `${p.employeeName} (${p.employeeCode})`,
    locale,
    size: 'A4',
    fileName: `payslip-${p.month}-${p.employeeCode || 'employee'}`,
    footerNote: 'This is a computer generated payslip',
    blocks: [
      {
        type: 'keyValues',
        columns: 2,
        rows: [
          { label: 'Employee', value: p.employeeName },
          { label: 'Code', value: p.employeeCode },
          { label: 'Month', value: p.month },
          { label: 'Days in employment', value: p.activeDays },
          { label: 'Unpaid days', value: p.unpaidDays },
          { label: 'Days paid', value: p.payableDays },
        ],
      },
      { type: 'heading', text: 'Earnings' },
      {
        type: 'table',
        columns,
        rows: part('earning'),
        footerRows: [{ name: 'Gross pay', amount: m(p.grossMinor) }],
        emptyText: 'None',
      },
      { type: 'heading', text: 'Deductions' },
      {
        type: 'table',
        columns,
        rows: part('deduction'),
        footerRows: [
          { name: 'Total deductions', amount: m(p.deductionsMinor) },
        ],
        emptyText: 'None',
      },
      {
        type: 'totals',
        rows: [{ label: 'Net pay', value: m(p.netMinor), strong: true }],
      },
    ],
  };
}

/** Every payslip of a run in one file, each starting on its own page. */
export function payslipBookPdf(
  month: string,
  slips: PayslipPrint[],
  locale: string,
): PdfDocument {
  const docs = slips.map((s) => payslipPdf(s, locale));
  return {
    title: `Payslips ${month}`,
    locale,
    size: 'A4',
    fileName: `payslips-${month}`,
    footerNote: docs[0]?.footerNote,
    blocks: docs.flatMap((d, i) => [
      ...(i ? [{ type: 'pageBreak' as const }] : []),
      { type: 'heading' as const, text: d.subtitle! },
      ...d.blocks,
    ]),
  };
}
