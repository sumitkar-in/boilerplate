import type { PdfBlock, PdfDocument } from '../../../core/pdf';

const label = (s: string) =>
  s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export interface StockDocumentPrint {
  number: string;
  type: string;
  documentDate: string;
  currency: string;
  narration: string | null;
  reversalOfId: string | null;
  lines: Array<{
    item: string;
    warehouse: string;
    quantity: string;
    unit: string;
    valueMinor: string;
  }>;
}

/** One stock document: what moved, where, and what it was worth (negative for stock going out). */
export function stockDocumentPdf(
  d: StockDocumentPrint,
  locale: string,
): PdfDocument {
  const net = d.lines.reduce((s, l) => s + BigInt(l.valueMinor), 0n);
  return {
    title: `${label(d.type)} ${d.number}`,
    locale,
    fileName: `stock-${d.number}`,
    watermark: d.reversalOfId ? 'REVERSAL' : undefined,
    footerNote: 'This is a computer generated document',
    blocks: [
      {
        type: 'keyValues',
        rows: [
          { label: 'Document no.', value: d.number },
          { label: 'Date', value: d.documentDate },
          { label: 'Type', value: label(d.type) },
          { label: 'Narration', value: d.narration ?? '' },
        ],
      },
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 4 },
          { key: 'warehouse', header: 'Warehouse', weight: 3 },
          { key: 'qty', header: 'Quantity', weight: 2, align: 'right' },
          { key: 'value', header: 'Value', weight: 2 },
        ],
        rows: d.lines.map((l) => ({
          item: l.item,
          warehouse: l.warehouse,
          qty: `${l.quantity} ${l.unit}`,
          value: { money: { minor: l.valueMinor, currency: d.currency } },
        })),
        footerRows: [
          {
            item: 'Net value',
            value: { money: { minor: net.toString(), currency: d.currency } },
          },
        ],
      },
    ],
  };
}

export interface TransferPrint {
  number: string;
  status: string;
  dispatchDate: string;
  fromWarehouse: string;
  toWarehouse: string;
  lines: Array<{
    sku: string;
    item: string;
    unit: string;
    lots?: Array<{ lotNo: string; imei2: string | null }>;
    sentQty: string;
    receivedQty: string;
    shortQty: string;
    inTransitQty: string;
  }>;
  events: Array<{
    status: string;
    number: string;
    reason: string | null;
    at: string | Date;
  }>;
}

/**
 * The transfer, as the dispatch note before anything arrives and as the goods received note once it has: the
 * received and short quantities come with it, and every stock document it produced is listed.
 */
export function transferPdf(t: TransferPrint, locale: string): PdfDocument {
  const nil = (q: string) => /^0*(\.0*)?$/.test(q);
  const received = t.lines.some((l) => !nil(l.receivedQty) || !nil(l.shortQty));
  const blocks: PdfBlock[] = [
    {
      type: 'keyValues',
      rows: [
        { label: 'Transfer no.', value: t.number },
        { label: 'Status', value: label(t.status) },
        { label: 'Dispatched on', value: t.dispatchDate },
        { label: 'From', value: t.fromWarehouse },
        { label: 'To', value: t.toWarehouse },
      ],
    },
    {
      type: 'table',
      columns: [
        { key: 'item', header: 'Item', weight: 5 },
        { key: 'sent', header: 'Sent', weight: 2, align: 'right' },
        { key: 'got', header: 'Received', weight: 2, align: 'right' },
        { key: 'short', header: 'Short', weight: 2, align: 'right' },
        { key: 'way', header: 'On the way', weight: 2, align: 'right' },
      ],
      rows: t.lines.map((l) => ({
        item: [
          `${l.sku} ${l.item}`,
          ...(l.lots ?? []).map((u) =>
            [u.lotNo, u.imei2].filter(Boolean).join(' / '),
          ),
        ].join('\n'),
        sent: `${l.sentQty} ${l.unit}`,
        got: `${l.receivedQty} ${l.unit}`,
        short: `${l.shortQty} ${l.unit}`,
        way: `${l.inTransitQty} ${l.unit}`,
      })),
    },
    { type: 'heading', text: 'Documents' },
    {
      type: 'table',
      columns: [
        { key: 'number', header: 'Stock document', weight: 3 },
        { key: 'status', header: 'Step', weight: 2 },
        { key: 'reason', header: 'Reason', weight: 4 },
      ],
      rows: t.events.map((e) => ({
        number: e.number,
        status: label(e.status),
        reason: e.reason ?? '',
      })),
    },
  ];
  return {
    title: received
      ? `Goods received note ${t.number}`
      : `Stock transfer ${t.number}`,
    locale,
    fileName: `${received ? 'grn' : 'transfer'}-${t.number}`,
    footerNote: 'This is a computer generated document',
    blocks,
  };
}

export interface OnHandPrint {
  rows: Array<{
    sku: string;
    item: string;
    warehouse: string;
    quantity: string;
    unit: string;
    valueMinor: string;
    currency: string;
  }>;
  total: number;
  totalValueMinor: string;
}

export function stockOnHandPdf(r: OnHandPrint, locale: string): PdfDocument {
  const currency = r.rows[0]?.currency;
  return {
    title: 'Stock on hand',
    locale,
    fileName: 'stock-on-hand',
    blocks: [
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 4 },
          { key: 'warehouse', header: 'Warehouse', weight: 3 },
          { key: 'qty', header: 'Quantity', weight: 2, align: 'right' },
          { key: 'value', header: 'Value', weight: 2 },
        ],
        rows: r.rows.map((x) => ({
          item: `${x.sku} ${x.item}`,
          warehouse: x.warehouse,
          qty: `${x.quantity} ${x.unit}`,
          value: { money: { minor: x.valueMinor, currency: x.currency } },
        })),
        footerRows: currency
          ? [
              {
                item: 'Total value',
                value: { money: { minor: r.totalValueMinor, currency } },
              },
            ]
          : [],
        emptyText: 'No stock',
      },
      ...(r.total > r.rows.length
        ? [
            {
              type: 'text' as const,
              muted: true,
              text: `Showing ${r.rows.length} of ${r.total} lines: filter by item or warehouse to see the rest.`,
            },
          ]
        : []),
    ],
  };
}

export type NearExpiryPrint = {
  days: number;
  asOf: string;
  total: number;
  totalValueMinor: string;
  rows: Array<{
    sku: string;
    item: string;
    lotNo: string;
    warehouse: string;
    expiryDate: string | null;
    daysLeft: number;
    expired: boolean;
    quantity: string;
    unit: string;
    valueMinor: string;
    currency: string;
  }>;
};

export function nearExpiryPdf(r: NearExpiryPrint, locale: string): PdfDocument {
  const currency = r.rows[0]?.currency;
  return {
    title: 'Near-expiry stock',
    subtitle: `Expired or expiring within ${r.days} days, as of ${r.asOf}`,
    locale,
    fileName: 'near-expiry',
    blocks: [
      {
        type: 'table',
        columns: [
          { key: 'item', header: 'Item', weight: 4 },
          { key: 'lot', header: 'Lot', weight: 2 },
          { key: 'warehouse', header: 'Warehouse', weight: 2 },
          { key: 'expiry', header: 'Expires', weight: 2 },
          { key: 'left', header: 'Days left', weight: 2, align: 'right' },
          { key: 'qty', header: 'Quantity', weight: 2, align: 'right' },
          { key: 'value', header: 'Value', weight: 2 },
        ],
        rows: r.rows.map((x) => ({
          item: `${x.sku} ${x.item}`,
          lot: x.lotNo,
          warehouse: x.warehouse,
          expiry: x.expiryDate ?? '',
          left: x.expired ? `Expired ${-x.daysLeft}` : String(x.daysLeft),
          qty: `${x.quantity} ${x.unit}`,
          value: { money: { minor: x.valueMinor, currency: x.currency } },
        })),
        footerRows: currency
          ? [
              {
                item: 'Total value',
                value: { money: { minor: r.totalValueMinor, currency } },
              },
            ]
          : [],
        emptyText: 'Nothing expires soon',
      },
      ...(r.total > r.rows.length
        ? [
            {
              type: 'text' as const,
              muted: true,
              text: `Showing ${r.rows.length} of ${r.total} lots: filter by warehouse to see the rest.`,
            },
          ]
        : []),
    ],
  };
}
