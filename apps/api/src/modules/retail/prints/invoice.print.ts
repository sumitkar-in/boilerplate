import { unitText } from './unit-text';
import {
  logoFromDataUrl,
  type PdfColumn,
  type PdfDocument,
} from '../../../core/pdf';
import { supplyEndorsement } from '../domain/gst-number';
import { taxBreakupBlocks, type TaxBreakupLine } from '../../accounting';
import type { InvoiceSnapshot } from '../invoice-snapshot';

export interface InvoicePrint {
  number: string;
  billDate: string;
  currency: string;
  subtotalMinor: string;
  billDiscountMinor: string;
  taxMinor: string;
  totalMinor: string;
  status: string;
  invoiceSnapshot: unknown;
  lines: Array<{
    item: string;
    tracking?: string;
    lotNo?: string | null;
    imei2?: string | null;
    quantity: string;
    unitPriceMinor: string;
    discountMinor: string;
    billDiscountMinor: string;
    amountMinor: string;
    hsnCode: string | null;
    unitCode: string | null;
  }>;
  taxLines?: TaxBreakupLine[];
}

export interface InvoiceLayout {
  invoiceTitle: string | null;
  invoiceTerms: string | null;
  invoiceFooter: string | null;
  invoicePaper: 'A4' | 'A5';
  invoiceShowHsn: boolean;
  invoiceShowDiscount: boolean;
  signatoryName?: string | null;
  signatureImage?: string | null;
}

/**
 * The full-page invoice. With tax it is a tax invoice; without, a bill of supply. Planning layout: an adviser
 * confirms the statutory fields before it is relied on.
 */
export function invoicePdf(
  bill: InvoicePrint,
  layout: InvoiceLayout,
  locale: string,
): PdfDocument {
  const m = (minor: string | bigint) => ({
    money: { minor: minor.toString(), currency: bill.currency },
  });
  const snap = bill.invoiceSnapshot as InvoiceSnapshot | null;
  const taxed = BigInt(bill.taxMinor) > 0n;
  const endorsement = supplyEndorsement(snap?.supplyCategory);
  const title =
    layout.invoiceTitle ||
    (taxed || endorsement ? 'Tax invoice' : 'Bill of supply');
  const discount = (l: InvoicePrint['lines'][number]) =>
    BigInt(l.discountMinor) + BigInt(l.billDiscountMinor);
  const showDiscount =
    layout.invoiceShowDiscount && bill.lines.some((l) => discount(l) > 0n);
  const columns: PdfColumn[] = [
    { key: 'item', header: 'Description', weight: 5 },
    ...(layout.invoiceShowHsn
      ? [{ key: 'hsn', header: 'HSN/SAC', weight: 2 }]
      : []),
    { key: 'qty', header: 'Qty', weight: 2, align: 'right' },
    { key: 'rate', header: 'Rate', weight: 2, align: 'right' },
    ...(showDiscount
      ? [
          {
            key: 'off',
            header: 'Discount',
            weight: 2,
            align: 'right' as const,
          },
        ]
      : []),
    ...(taxed
      ? [{ key: 'gst', header: 'GST %', weight: 1, align: 'right' as const }]
      : []),
    { key: 'amount', header: 'Amount', weight: 2, align: 'right' },
  ];
  const rate = (lineNo: number) =>
    (bill.taxLines ?? [])
      .filter((t) => t.itemNo === lineNo)
      .reduce((sum, t) => sum + t.rateBp, 0) / 100;
  const rows = [
    { label: 'Invoice no.', value: bill.number },
    { label: 'Date', value: bill.billDate },
    ...(snap?.seller.gstin
      ? [{ label: 'Seller GSTIN', value: snap.seller.gstin }]
      : []),
    ...(snap?.placeOfSupply
      ? [{ label: 'Place of supply', value: snap.placeOfSupply }]
      : []),
    ...(snap?.buyer
      ? [
          { label: 'Billed to', value: snap.buyer.name },
          ...(snap.buyer.gstin
            ? [{ label: 'Buyer GSTIN', value: snap.buyer.gstin }]
            : []),
          ...(snap.buyer.shipTo
            ? [{ label: 'Ship to', value: snap.buyer.shipTo }]
            : []),
          ...(snap.buyer.address
            ? [{ label: 'Address', value: snap.buyer.address }]
            : []),
        ]
      : [{ label: 'Billed to', value: 'Walk-in customer' }]),
    ...(snap?.fields ?? []),
    // A counter sale is never under reverse charge, and the invoice has to say so.
    ...(taxed || endorsement ? [{ label: 'Reverse charge', value: 'No' }] : []),
  ];
  return {
    title,
    locale,
    size: layout.invoicePaper,
    fileName: `invoice-${bill.number}`,
    footerNote: layout.invoiceFooter ?? 'This is a computer generated invoice',
    watermark: bill.status === 'returned' ? 'RETURNED' : undefined,
    blocks: [
      { type: 'keyValues', columns: 2, rows },
      {
        type: 'table',
        columns,
        rows: bill.lines.map((l, i) => ({
          gst: `${rate(i + 1)}%`,
          item: [l.item, unitText(l)].filter(Boolean).join('\n'),
          hsn: l.hsnCode ?? '',
          qty: `${l.quantity} ${l.unitCode ?? ''}`.trim(),
          rate: m(l.unitPriceMinor),
          off: m(discount(l)),
          amount: m(l.amountMinor),
        })),
      },
      ...taxBreakupBlocks(bill.taxLines ?? [], bill.currency),
      {
        type: 'totals',
        rows: [
          { label: 'Taxable value', value: m(bill.subtotalMinor) },
          { label: 'Tax', value: m(bill.taxMinor) },
          { label: 'Total', value: m(bill.totalMinor), strong: true },
        ],
      },
      ...(endorsement ? [{ type: 'text' as const, text: endorsement }] : []),
      ...(layout.invoiceTerms
        ? [{ type: 'text' as const, text: layout.invoiceTerms, muted: true }]
        : []),
      { type: 'spacer', height: 18 },
      {
        type: 'signature',
        name: layout.signatoryName,
        // The bytes were checked when the picture was saved.
        image: layout.signatureImage
          ? logoFromDataUrl(layout.signatureImage, layout.signatureImage.length)
          : undefined,
      },
    ],
  };
}
