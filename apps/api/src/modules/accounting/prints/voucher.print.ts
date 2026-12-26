import type { PdfDocument } from '../../../core/pdf';
import { taxBreakupBlocks, type TaxBreakupLine } from './tax-breakup';

export interface VoucherPrint {
  number: string;
  voucherDate: string;
  typeName: string;
  narration: string | null;
  currency: string;
  totalMinor: string;
  isReversal: boolean;
  taxLines?: TaxBreakupLine[];
  lines: Array<{
    ledgerCode: string;
    ledgerName: string;
    narration: string | null;
    debitMinor: string;
    creditMinor: string;
  }>;
}

/** A posted voucher: its details, every line with its ledger, and the debit and credit totals. */
export type PrintTemplate = {
  title: string | null;
  footer: string | null;
  terms: string | null;
};

export function voucherPdf(
  v: VoucherPrint,
  locale: string,
  template?: PrintTemplate,
): PdfDocument {
  const money = (minor: string) => ({ money: { minor, currency: v.currency } });
  const dash = (minor: string) => (minor === '0' ? '' : money(minor));
  return {
    title: `${template?.title || v.typeName || 'Voucher'} ${v.number}`,
    locale,
    fileName: `voucher-${v.number}`,
    watermark: v.isReversal ? 'REVERSAL' : undefined,
    footerNote: template?.footer || 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'Voucher no.', value: v.number },
          { label: 'Date', value: v.voucherDate },
          { label: 'Type', value: v.typeName },
          { label: 'Amount', value: money(v.totalMinor) },
        ],
      },
      ...(v.narration
        ? [{ type: 'text' as const, text: `Narration: ${v.narration}` }]
        : []),
      {
        type: 'table',
        columns: [
          { key: 'ledger', header: 'Ledger', weight: 4 },
          { key: 'narration', header: 'Narration', weight: 3 },
          { key: 'debit', header: 'Debit', weight: 2, align: 'right' },
          { key: 'credit', header: 'Credit', weight: 2, align: 'right' },
        ],
        rows: v.lines.map((l) => ({
          ledger: `${l.ledgerCode} ${l.ledgerName}`.trim(),
          narration: l.narration ?? '',
          debit: dash(l.debitMinor),
          credit: dash(l.creditMinor),
        })),
        footerRows: [
          {
            ledger: 'Total',
            debit: money(
              v.lines.reduce((s, l) => s + BigInt(l.debitMinor), 0n).toString(),
            ),
            credit: money(
              v.lines
                .reduce((s, l) => s + BigInt(l.creditMinor), 0n)
                .toString(),
            ),
          },
        ],
      },
      ...taxBreakupBlocks(v.taxLines ?? [], v.currency),
      ...(template?.terms
        ? [{ type: 'text' as const, text: template.terms }]
        : []),
    ],
  };
}
