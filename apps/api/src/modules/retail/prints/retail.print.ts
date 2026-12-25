import type { InvoiceSnapshot } from '../invoice-snapshot';
import { unitText } from './unit-text';
import type { PdfDocument } from '../../../core/pdf';
import { taxBreakupBlocks, type TaxBreakupLine } from '../../accounting';

const label = (s: string) =>
  s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export interface BillPrint {
  number: string;
  billDate: string;
  status: string;
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  lines: Array<{
    item: string;
    tracking?: string;
    lotNo?: string | null;
    imei2?: string | null;
    quantity: string;
    unitPriceMinor: string;
    discountMinor: string;
    amountMinor: string;
  }>;
  payments: Array<{ name: string; amountMinor: string }>;
  taxLines?: TaxBreakupLine[];
}

/** The counter receipt: narrow paper, items, tax and how it was paid. */
export function billPdf(
  b: BillPrint & { invoiceSnapshot?: unknown },
  locale: string,
  layout?: { receiptShowLogo: boolean; receiptTerms: string | null },
): PdfDocument {
  const fields = (b.invoiceSnapshot as InvoiceSnapshot | null)?.fields;
  const m = (minor: string) => ({ money: { minor, currency: b.currency } });
  const discount = b.lines.reduce((s, l) => s + BigInt(l.discountMinor), 0n);
  return {
    title: `Bill ${b.number}`,
    subtitle: b.billDate,
    locale,
    size: 'receipt',
    fileName: `bill-${b.number}`,
    watermark: b.status === 'returned' ? 'RETURNED' : undefined,
    footerNote: 'Thank you',
    receiptLogo: layout?.receiptShowLogo,
    blocks: [
      ...(fields?.length ? [{ type: 'keyValues' as const, rows: fields }] : []),
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 5 },
          { key: 'qty', header: 'Qty', weight: 1, align: 'right' },
          { key: 'amount', header: 'Amount', weight: 2 },
        ],
        rows: b.lines.map((l) => ({
          item: [l.item, unitText(l)].filter(Boolean).join('\n'),
          qty: l.quantity,
          amount: m(l.amountMinor),
        })),
      },
      ...taxBreakupBlocks(b.taxLines ?? [], b.currency),
      {
        type: 'totals',
        rows: [
          ...(discount > 0n
            ? [{ label: 'Discount given', value: m(discount.toString()) }]
            : []),
          { label: 'Subtotal', value: m(b.subtotalMinor) },
          { label: 'Tax', value: m(b.taxMinor) },
          { label: 'Total', value: m(b.totalMinor), strong: true },
          ...b.payments.map((p) => ({
            label: p.name,
            value: m(p.amountMinor),
          })),
        ],
      },
      ...(layout?.receiptTerms
        ? [{ type: 'text' as const, text: layout.receiptTerms, muted: true }]
        : []),
    ],
  };
}

export interface PurchasePrint {
  number: string;
  supplierBillNo: string;
  purchaseDate: string;
  status: string;
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  lines: Array<{
    item: string;
    quantity: string;
    receivedQuantity: string;
    unitCostMinor: string;
    discountMinor: string;
    amountMinor: string;
  }>;
  taxLines?: TaxBreakupLine[];
}

export function purchasePdf(p: PurchasePrint, locale: string): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: p.currency } });
  const discount = p.lines.reduce((s, l) => s + BigInt(l.discountMinor), 0n);
  return {
    title: `Purchase ${p.number}`,
    locale,
    fileName: `purchase-${p.number}`,
    footerNote: 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'Purchase no.', value: p.number },
          { label: 'Supplier bill', value: p.supplierBillNo },
          { label: 'Date', value: p.purchaseDate },
          { label: 'Status', value: label(p.status) },
        ],
      },
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 4 },
          { key: 'qty', header: 'Ordered', weight: 2, align: 'right' },
          { key: 'got', header: 'Received', weight: 2, align: 'right' },
          { key: 'cost', header: 'Unit cost', weight: 2 },
          { key: 'amount', header: 'Amount', weight: 2 },
        ],
        rows: p.lines.map((l) => ({
          item: l.item,
          qty: l.quantity,
          got: l.receivedQuantity,
          cost: m(l.unitCostMinor),
          amount: m(l.amountMinor),
        })),
      },
      ...taxBreakupBlocks(p.taxLines ?? [], p.currency),
      {
        type: 'totals',
        rows: [
          ...(discount > 0n
            ? [{ label: 'Discount received', value: m(discount.toString()) }]
            : []),
          { label: 'Subtotal', value: m(p.subtotalMinor) },
          { label: 'Tax', value: m(p.taxMinor) },
          { label: 'Total', value: m(p.totalMinor), strong: true },
        ],
      },
    ],
  };
}

export interface GrnPrint {
  number: string;
  purchaseNumber: string;
  supplierBillNo: string;
  receiptDate: string;
  lines: Array<{ sku: string; item: string; quantity: string }>;
}

export function grnPdf(g: GrnPrint, locale: string): PdfDocument {
  return {
    title: `Goods received note ${g.number}`,
    locale,
    fileName: `grn-${g.number}`,
    footerNote: 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'GRN no.', value: g.number },
          { label: 'Purchase', value: g.purchaseNumber },
          { label: 'Supplier bill', value: g.supplierBillNo },
          { label: 'Received on', value: g.receiptDate },
        ],
      },
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 6 },
          {
            key: 'qty',
            header: 'Quantity received',
            weight: 2,
            align: 'right',
          },
        ],
        rows: g.lines.map((l) => ({
          item: `${l.sku} ${l.item}`.trim(),
          qty: l.quantity,
        })),
      },
    ],
  };
}

export interface ReturnPrint {
  kind: string;
  number: string;
  sourceNumber: string;
  sourceDate?: string;
  sellerGstin?: string | null;
  partyGstin?: string | null;
  returnDate: string;
  reason: string;
  currency: string;
  subtotalMinor: string;
  taxMinor: string;
  totalMinor: string;
  lines: Array<{ item: string; quantity: string; netMinor: string }>;
  refunds: Array<{ name: string; amountMinor: string }>;
  taxLines?: TaxBreakupLine[];
}

/** A sales return (credit note) or purchase return (debit note). */
export function returnPdf(r: ReturnPrint, locale: string): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: r.currency } });
  const sale = r.kind === 'sale';
  return {
    title: `${sale ? 'Sales' : 'Purchase'} return ${r.number}`,
    locale,
    fileName: `${sale ? 'sales' : 'purchase'}-return-${r.number}`,
    footerNote: 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'Return no.', value: r.number },
          { label: sale ? 'Bill' : 'Purchase', value: r.sourceNumber },
          { label: 'Date', value: r.returnDate },
          { label: 'Reason', value: r.reason },
          ...(r.sourceDate
            ? [{ label: 'Original date', value: r.sourceDate }]
            : []),
          ...(r.sellerGstin
            ? [{ label: 'Our GSTIN', value: r.sellerGstin }]
            : []),
          ...(r.partyGstin
            ? [{ label: 'Their GSTIN', value: r.partyGstin }]
            : []),
        ],
      },
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 5 },
          { key: 'qty', header: 'Qty', weight: 1, align: 'right' },
          { key: 'amount', header: 'Amount', weight: 2 },
        ],
        rows: r.lines.map((l) => ({
          item: l.item,
          qty: l.quantity,
          amount: m(l.netMinor),
        })),
      },
      ...taxBreakupBlocks(r.taxLines ?? [], r.currency),
      {
        type: 'totals',
        rows: [
          { label: 'Subtotal', value: m(r.subtotalMinor) },
          { label: 'Tax', value: m(r.taxMinor) },
          { label: 'Total', value: m(r.totalMinor), strong: true },
          ...r.refunds.map((x) => ({
            label: `Refunded: ${x.name}`,
            value: m(x.amountMinor),
          })),
        ],
      },
    ],
  };
}
