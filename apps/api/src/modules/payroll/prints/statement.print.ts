import type { PdfDocument } from '../../../core/pdf';

export interface StatementPrint {
  year: number;
  currency: string;
  employeeName: string;
  employeeCode: string;
  regime: string | null;
  lines: Array<{ name: string; kind: string; amountMinor: string }>;
  perquisites: Array<{
    month: string;
    kind: string;
    valueMinor: string;
    recoveredMinor: string;
    taxableMinor: string;
  }>;
  deductions: Array<{ name: string; amountMinor: string }>;
  taxableMinor: string;
  tdsMinor: string;
}

/** The employer's own statement of a year. It is not the tax portal's salary certificate, and says so. */
export function statementPdf(p: StatementPrint, locale: string): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: p.currency } });
  const label = `${p.year}-${String((p.year + 1) % 100).padStart(2, '0')}`;
  const amount = (header: string, key: string) => ({
    key,
    header,
    weight: 2,
    align: 'right' as const,
  });
  const part = (kind: string) =>
    p.lines
      .filter((l) => l.kind === kind)
      .map((l) => ({ name: l.name, amount: m(l.amountMinor) }));
  const columns = [
    { key: 'name', header: 'Component', weight: 4 },
    amount('Amount', 'amount'),
  ];
  return {
    title: `Salary and tax statement ${label}`,
    subtitle: `${p.employeeName} (${p.employeeCode})`,
    locale,
    size: 'A4',
    fileName: `salary-statement-${label}-${p.employeeCode || 'employee'}`,
    footerNote:
      'Issued by the employer from payroll records. It is not the certificate issued through the tax department portal.',
    blocks: [
      { type: 'heading', text: 'Earnings' },
      { type: 'table', columns, rows: part('earning'), emptyText: 'None' },
      { type: 'heading', text: 'Deductions from pay' },
      { type: 'table', columns, rows: part('deduction'), emptyText: 'None' },
      { type: 'heading', text: 'Benefits in kind (perquisites)' },
      {
        type: 'table',
        columns: [
          { key: 'month', header: 'Month', weight: 2 },
          { key: 'kind', header: 'Nature', weight: 2 },
          amount('Value', 'value'),
          amount('Recovered', 'recovered'),
          amount('Taxable', 'taxable'),
        ],
        rows: p.perquisites.map((q) => ({
          month: q.month,
          kind: q.kind,
          value: m(q.valueMinor),
          recovered: m(q.recoveredMinor),
          taxable: m(q.taxableMinor),
        })),
        emptyText: 'None',
      },
      {
        type: 'heading',
        text: `Allowed against tax (${p.regime ?? 'no'} regime)`,
      },
      {
        type: 'table',
        columns,
        rows: p.deductions.map((d) => ({
          name: d.name.replace(/^group:/, 'Total ').replaceAll('_', ' '),
          amount: m(d.amountMinor),
        })),
        emptyText: 'None',
      },
      {
        type: 'totals',
        rows: [
          { label: 'Taxable pay', value: m(p.taxableMinor) },
          { label: 'Tax withheld', value: m(p.tdsMinor), strong: true },
        ],
      },
    ],
  };
}
