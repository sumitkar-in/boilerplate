import type { PdfCell, PdfDocument } from '../../../core/pdf';
import type { EinvoiceSource } from '../domain/einvoice';
import type { PrintTemplate } from './voucher.print';

/** The size of the e-invoice QR code on the page, in points (about 35 mm). */
const QR_POINTS = 100;

export interface TaxInvoicePrint extends EinvoiceSource {
  branchId: string | null;
  /** What the customer owes: the items and tax, with anything collected or rounded. */
  totalMinor: bigint;
  dueDate: string | null;
  narration: string | null;
  /** What each item is, by position. */
  descriptions: string[];
  isReversed: boolean;
  irn?: { number: string; ackNo: string | null; qr: Buffer | null };
}

/** What a zero-rated invoice has to say about itself. */
const ENDORSEMENT: Record<string, string> = {
  sez_with_tax:
    'Supply meant for SEZ unit or developer on payment of integrated tax',
  sez_without_tax:
    'Supply meant for SEZ unit or developer under letter of undertaking without payment of integrated tax',
  export_with_tax: 'Supply meant for export on payment of integrated tax',
  export_without_tax:
    'Supply meant for export under letter of undertaking without payment of integrated tax',
};

const HEADS = ['cgst', 'sgst', 'igst', 'cess'] as const;

const titleOf = (v: TaxInvoicePrint, taxed: boolean) => {
  if (v.kind === 'sales_return') return 'Credit note';
  if (v.original) return 'Debit note';
  return taxed || ENDORSEMENT[v.category] ? 'Tax invoice' : 'Bill of supply';
};

/**
 * The invoice or credit note handed to the customer, with what rule 46 asks for. Planning layout: an adviser
 * confirms the statutory fields before it is relied on.
 */
export function taxInvoicePdf(
  v: TaxInvoicePrint,
  locale: string,
  template?: PrintTemplate,
): PdfDocument {
  const m = (minor: bigint): PdfCell => ({
    money: { minor: minor.toString(), currency: v.currency },
  });
  const sum = (pick: (i: TaxInvoicePrint['items'][number]) => bigint) =>
    v.items.reduce((s, i) => s + pick(i), 0n);
  const heads = HEADS.filter((h) => sum((i) => i[h]) > 0n);
  const taxable = sum((i) => i.taxableMinor);
  const tax = heads.reduce((s, h) => s + sum((i) => i[h]), 0n);
  const other = v.totalMinor - taxable - tax;
  const taxed = heads.length > 0;
  const address = [v.buyer.address, v.buyer.city, v.buyer.pin]
    .filter(Boolean)
    .join(', ');
  const note = v.kind === 'sales_return';
  const optional = (label: string, value: string | null | undefined) =>
    value ? [{ label, value }] : [];
  return {
    title: template?.title || titleOf(v, taxed),
    locale,
    fileName: `${note ? 'credit-note' : 'invoice'}-${v.documentNo}`,
    branchId: v.branchId,
    watermark: v.isReversed ? 'CANCELLED' : undefined,
    footerNote: template?.footer || 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        columns: 2,
        rows: [
          {
            label: note
              ? 'Credit note no.'
              : v.original
                ? 'Debit note no.'
                : 'Invoice no.',
            value: v.documentNo,
          },
          { label: 'Date', value: v.date },
          ...optional('Due date', v.dueDate),
          ...optional('Against invoice', v.original?.documentNo),
          ...optional('Invoice date', v.original?.date),
          ...optional('Our GSTIN', v.seller.gstin),
          ...optional('Place of supply', v.placeOfSupply),
          { label: 'Billed to', value: v.buyer.name },
          ...optional('Buyer GSTIN', v.buyer.gstin),
          ...optional('Address', address),
          { label: 'Reverse charge', value: v.reverseCharge ? 'Yes' : 'No' },
        ],
      },
      {
        type: 'table',
        columns: [
          { key: 'n', header: '#', weight: 1, align: 'right' },
          { key: 'item', header: 'Description', weight: 4 },
          { key: 'hsn', header: 'HSN/SAC', weight: 2 },
          { key: 'qty', header: 'Qty', weight: 2, align: 'right' },
          {
            key: 'taxable',
            header: 'Taxable value',
            weight: 3,
            align: 'right',
          },
          ...(taxed
            ? [
                {
                  key: 'rate',
                  header: 'GST %',
                  weight: 1.5,
                  align: 'right' as const,
                },
                ...heads.map((h) => ({
                  key: h,
                  header: h.toUpperCase(),
                  weight: 2.6,
                  align: 'right' as const,
                })),
              ]
            : []),
        ],
        rows: v.items.map((i, at) => ({
          n: at + 1,
          item: v.descriptions[at] ?? '',
          hsn: i.hsnCode ?? '',
          qty: i.quantity
            ? `${Number(i.quantity)} ${i.unitCode ?? ''}`.trim()
            : '',
          taxable: m(i.taxableMinor),
          rate: i.rateBp / 100,
          ...Object.fromEntries(heads.map((h) => [h, m(i[h])])),
        })),
      },
      {
        type: 'totals',
        rows: [
          { label: 'Taxable value', value: m(taxable) },
          ...heads.map((h) => ({
            label: h.toUpperCase(),
            value: m(sum((i) => i[h])),
          })),
          ...(other === 0n
            ? []
            : [{ label: 'Other charges and rounding', value: m(other) }]),
          { label: 'Total', value: m(v.totalMinor), strong: true },
        ],
      },
      ...(ENDORSEMENT[v.category]
        ? [{ type: 'text' as const, text: ENDORSEMENT[v.category] }]
        : []),
      ...(v.narration ? [{ type: 'text' as const, text: v.narration }] : []),
      ...(v.irn
        ? [
            {
              type: 'text' as const,
              text: [
                `IRN: ${v.irn.number}`,
                v.irn.ackNo && `Ack no.: ${v.irn.ackNo}`,
              ]
                .filter(Boolean)
                .join('   '),
            },
            ...(v.irn.qr
              ? [{ type: 'image' as const, image: v.irn.qr, size: QR_POINTS }]
              : []),
          ]
        : []),
      ...(template?.terms
        ? [{ type: 'text' as const, text: template.terms, muted: true }]
        : []),
      { type: 'spacer', height: 18 },
      { type: 'signature' },
    ],
  };
}
