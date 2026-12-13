import type { PdfDocument } from '../../../core/pdf';

const label = (s: string) =>
  s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export interface AssetRegisterPrint {
  currency: string;
  rows: Array<{
    assetNo: string;
    name: string;
    purchaseDate: string;
    status: string;
    costMinor: string;
    depreciatedMinor: string;
    bookValueMinor: string;
  }>;
  total: number;
}

/** The asset register: what each asset cost, what has been written off and what is left. */
export function assetRegisterPdf(
  r: AssetRegisterPrint,
  locale: string,
): PdfDocument {
  const sum = (k: 'costMinor' | 'depreciatedMinor' | 'bookValueMinor') =>
    r.rows.reduce((s, x) => s + BigInt(x[k]), 0n).toString();
  const m = (minor: string) => ({ money: { minor, currency: r.currency } });
  return {
    title: 'Asset register',
    locale,
    size: 'A4',
    orientation: 'landscape',
    fileName: 'asset-register',
    blocks: [
      {
        type: 'table',
        columns: [
          { key: 'no', header: 'Asset no.', weight: 2 },
          { key: 'name', header: 'Name', weight: 4 },
          { key: 'bought', header: 'Purchased', weight: 2 },
          { key: 'status', header: 'Status', weight: 2 },
          { key: 'cost', header: 'Cost', weight: 3 },
          { key: 'dep', header: 'Depreciated', weight: 3 },
          { key: 'book', header: 'Book value', weight: 3 },
        ],
        rows: r.rows.map((x) => ({
          no: x.assetNo,
          name: x.name,
          bought: x.purchaseDate,
          status: label(x.status),
          cost: m(x.costMinor),
          dep: m(x.depreciatedMinor),
          book: m(x.bookValueMinor),
        })),
        footerRows: [
          {
            no: 'Total',
            cost: m(sum('costMinor')),
            dep: m(sum('depreciatedMinor')),
            book: m(sum('bookValueMinor')),
          },
        ],
        emptyText: 'No assets',
      },
      ...(r.total > r.rows.length
        ? [
            {
              type: 'text' as const,
              muted: true,
              text: `Showing ${r.rows.length} of ${r.total} assets: search or filter to see the rest.`,
            },
          ]
        : []),
    ],
  };
}

export interface DepreciationRunPrint {
  currency: string;
  periodEnd: string;
  totalMinor: string;
  lines: Array<{
    assetNo: string;
    name: string;
    fromDate: string;
    toDate: string;
    amountMinor: string;
    bookValueAfterMinor: string;
  }>;
}

export function depreciationRunPdf(
  r: DepreciationRunPrint,
  locale: string,
): PdfDocument {
  const m = (minor: string) => ({ money: { minor, currency: r.currency } });
  return {
    title: 'Depreciation schedule',
    subtitle: `Through ${r.periodEnd}`,
    locale,
    fileName: `depreciation-${r.periodEnd}`,
    blocks: [
      {
        type: 'table',
        columns: [
          { key: 'asset', header: 'Asset', weight: 4 },
          { key: 'period', header: 'Period', weight: 3 },
          { key: 'amount', header: 'Depreciation', weight: 3 },
          { key: 'book', header: 'Book value after', weight: 3 },
        ],
        rows: r.lines.map((l) => ({
          asset: `${l.assetNo} ${l.name}`,
          period: `${l.fromDate} to ${l.toDate}`,
          amount: m(l.amountMinor),
          book: m(l.bookValueAfterMinor),
        })),
        footerRows: [{ asset: 'Total', amount: m(r.totalMinor) }],
        emptyText: 'Nothing was depreciated',
      },
    ],
  };
}
