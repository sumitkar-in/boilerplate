import type { PdfDocument } from '../../../core/pdf';

export interface BillPrint {
  billNo: string;
  direction: 'receivable' | 'payable';
  status: string;
  partyCode: string;
  partyName: string;
  voucherNumber: string;
  billDate: string;
  dueDate: string;
  currency: string;
  amountMinor: string;
  allocatedMinor: string;
  outstandingMinor: string;
}

const label = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** A bill with its party, dates and how much of it has been settled. */
export function billPdf(b: BillPrint, locale: string): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: b.currency } });
  return {
    title: `${label(b.direction)} bill ${b.billNo}`,
    locale,
    fileName: `bill-${b.billNo}`,
    watermark: b.status === 'reversed' ? 'REVERSED' : undefined,
    footerNote: 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'Bill no.', value: b.billNo },
          { label: 'Status', value: label(b.status) },
          { label: 'Party', value: `${b.partyCode} ${b.partyName}` },
          { label: 'Voucher', value: b.voucherNumber },
          { label: 'Bill date', value: b.billDate },
          { label: 'Due date', value: b.dueDate },
        ],
      },
      {
        type: 'totals',
        rows: [
          { label: 'Amount', value: m(b.amountMinor) },
          { label: 'Allocated', value: m(b.allocatedMinor) },
          { label: 'Outstanding', value: m(b.outstandingMinor), strong: true },
        ],
      },
    ],
  };
}
