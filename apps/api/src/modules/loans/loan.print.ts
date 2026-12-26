import type { PdfDocument } from '../../core/pdf';

export interface LoanPrint {
  accountNo: string;
  party: string;
  currency: string;
  principalMinor: string;
  outstandingMinor: string;
  accruedMinor: string;
  rateBp: number;
  startDate: string;
  status: string;
  asOn: string;
  events: Array<{
    eventDate: string;
    type: string;
    principalMinor: string;
    interestMinor: string;
    penaltyMinor: string;
  }>;
}

const money = (p: LoanPrint, minor: string) => ({
  money: { minor, currency: p.currency },
});

const terms = (p: LoanPrint) => ({
  type: 'keyValues' as const,
  columns: 2 as const,
  rows: [
    { label: 'Borrower or lender', value: p.party },
    { label: 'Principal', value: money(p, p.principalMinor) },
    { label: 'Yearly rate', value: `${(p.rateBp / 100).toFixed(2)}%` },
    { label: 'Started on', value: p.startDate },
  ],
});

export function loanStatementPdf(p: LoanPrint, locale: string): PdfDocument {
  const amount = (key: string, header: string) => ({
    key,
    header,
    weight: 2,
    align: 'right' as const,
  });
  return {
    title: `Loan statement ${p.accountNo}`,
    subtitle: `As on ${p.asOn}`,
    locale,
    size: 'A4',
    fileName: `loan-statement-${p.accountNo}`,
    blocks: [
      terms(p),
      {
        type: 'table',
        columns: [
          { key: 'date', header: 'Date', weight: 2 },
          { key: 'type', header: 'Entry', weight: 3 },
          amount('principal', 'Principal'),
          amount('interest', 'Interest'),
          amount('penalty', 'Penalty'),
        ],
        rows: p.events.map((e) => ({
          date: e.eventDate,
          type: e.type.replaceAll('_', ' '),
          principal: money(p, e.principalMinor),
          interest: money(p, e.interestMinor),
          penalty: money(p, e.penaltyMinor),
        })),
        emptyText: 'No entries',
      },
      {
        type: 'keyValues',
        rows: [
          {
            label: 'Principal outstanding',
            value: money(p, p.outstandingMinor),
          },
          {
            label: 'Interest accrued, unpaid',
            value: money(p, p.accruedMinor),
          },
        ],
      },
    ],
  };
}

export function closureLetterPdf(p: LoanPrint, locale: string): PdfDocument {
  return {
    title: `Loan closure ${p.accountNo}`,
    subtitle: `Issued on ${p.asOn}`,
    locale,
    size: 'A4',
    fileName: `loan-closure-${p.accountNo}`,
    blocks: [
      terms(p),
      {
        type: 'text',
        text: `This loan was closed on ${p.events[0]?.eventDate ?? p.asOn}. Nothing remains due on it.`,
      },
      { type: 'signature', name: 'Authorised signatory' },
    ],
  };
}
