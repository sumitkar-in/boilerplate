import type { PdfBrand } from '../../../core/pdf/pdf.types';
import type { ReceiptRow } from '../domain/escpos';
import type { InvoiceSnapshot } from '../invoice-snapshot';
import type { BillPrint } from './retail.print';

/** A thermal printer has no rupee sign, so amounts carry plain letters. */
const SYMBOLS: Record<string, string> = { INR: 'Rs.' };

const amount = (minor: string, currency: string) => {
  const digits = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions().maximumFractionDigits!;
  const negative = minor.startsWith('-');
  const text = minor.replace('-', '').padStart(digits + 1, '0');
  const whole = text.slice(0, text.length - digits);
  return `${negative ? '-' : ''}${whole}${digits ? `.${text.slice(-digits)}` : ''}`;
};

export function receiptRows(
  b: BillPrint & { invoiceSnapshot?: unknown },
  brand: PdfBrand,
): ReceiptRow[] {
  const m = (minor: string) => amount(minor, b.currency);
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
    ...b.lines.map((l) => ({
      left: `${l.item} x ${l.quantity}`,
      right: m(l.amountMinor),
    })),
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
    { left: 'Thank you', center: true },
  ];
}
