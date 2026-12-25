import { unitText } from './unit-text';
import type { PdfBrand } from '../../../core/pdf/pdf.types';
import { majorText } from '../domain/format';
import type { ReceiptRow } from '../domain/escpos';
import type { InvoiceSnapshot } from '../invoice-snapshot';
import type { BillPrint } from './retail.print';

/** A thermal printer has no rupee sign, so amounts carry plain letters. */
const SYMBOLS: Record<string, string> = { INR: 'Rs.' };

export function receiptRows(
  b: BillPrint & { invoiceSnapshot?: unknown },
  brand: PdfBrand,
  terms?: string | null,
): ReceiptRow[] {
  const m = (minor: string) => majorText(minor, b.currency);
  const seller = (b.invoiceSnapshot as InvoiceSnapshot | null)?.seller;
  const head: ReceiptRow[] = [
    { left: brand.name, center: true, bold: true },
    ...(seller?.address ? [{ left: seller.address, center: true }] : []),
    ...(seller?.gstin ? [{ left: `GSTIN ${seller.gstin}`, center: true }] : []),
    'rule',
    { left: `Bill ${b.number}`, right: b.billDate },
    ...(b.status === 'returned'
      ? [{ left: 'RETURNED', center: true, bold: true }]
      : []),
    'rule',
  ];
  return [
    ...head,
    ...b.lines.flatMap((l) => [
      { left: `${l.item} x ${l.quantity}`, right: m(l.amountMinor) },
      ...(unitText(l) ? [{ left: `  ${unitText(l)}` }] : []),
    ]),
    'rule',
    { left: 'Subtotal', right: m(b.subtotalMinor) },
    ...(b.taxLines ?? []).map((t) => ({
      left: t.label,
      right: m(t.amountMinor.toString()),
    })),
    {
      left: `Total ${SYMBOLS[b.currency] ?? b.currency}`,
      right: m(b.totalMinor),
      bold: true,
    },
    ...b.payments.map((p) => ({ left: p.name, right: m(p.amountMinor) })),
    'rule',
    ...(terms ? [{ left: terms, center: true }] : []),
    { left: 'Thank you', center: true },
  ];
}
