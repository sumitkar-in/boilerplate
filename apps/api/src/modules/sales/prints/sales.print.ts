import type { SalesDocumentKind } from '@boilerplate/contracts';
import type { PdfDocument } from '../../../core/pdf';
import type { StoredLine } from '../entities/sales';

const TITLE: Record<SalesDocumentKind, string> = {
  quotation: 'Quotation',
  proforma: 'Proforma invoice',
  sales_order: 'Sales order',
  delivery_challan: 'Delivery challan',
  purchase_order: 'Purchase order',
};

export interface SalesPrint {
  kind: SalesDocumentKind;
  number: string;
  documentDate: string;
  validUntil: string | null;
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  notes: string | null;
  status: string;
  lines: StoredLine[];
}

export function salesPdf(
  d: SalesPrint,
  party: string | null,
  locale: string,
  terms?: string | null,
): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: d.currency } });
  // A challan travels with goods: it lists what is sent, not what is owed.
  const priced = d.kind !== 'delivery_challan';
  return {
    title: `${TITLE[d.kind]} ${d.number}`,
    locale,
    fileName: `${d.kind.replace('_', '-')}-${d.number}`,
    footerNote: 'This is not a tax invoice',
    watermark: d.status === 'cancelled' ? 'CANCELLED' : undefined,
    blocks: [
      {
        type: 'keyValues',
        columns: 2,
        rows: [
          { label: 'Number', value: d.number },
          { label: 'Date', value: d.documentDate },
          ...(d.validUntil
            ? [{ label: 'Valid until', value: d.validUntil }]
            : []),
          ...(party
            ? [
                {
                  label: d.kind === 'purchase_order' ? 'Supplier' : 'Customer',
                  value: party,
                },
              ]
            : []),
        ],
      },
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 5 },
          { key: 'qty', header: 'Qty', weight: 1, align: 'right' },
          ...(priced
            ? [
                {
                  key: 'rate',
                  header: 'Rate',
                  weight: 2,
                  align: 'right' as const,
                },
              ]
            : []),
        ],
        rows: d.lines.map((l) => ({
          item: l.item,
          qty: l.quantity,
          rate: m(l.unitPriceMinor),
        })),
      },
      ...(priced
        ? [
            {
              type: 'totals' as const,
              rows: [
                { label: 'Subtotal', value: m(d.subtotalMinor) },
                { label: 'Tax', value: m(d.taxMinor) },
                { label: 'Total', value: m(d.totalMinor), strong: true },
              ],
            },
          ]
        : []),
      ...(d.notes
        ? [{ type: 'text' as const, text: d.notes, muted: true }]
        : []),
      ...(terms ? [{ type: 'text' as const, text: terms, muted: true }] : []),
    ],
  };
}
