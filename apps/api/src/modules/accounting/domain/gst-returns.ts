import type { TaxHead } from '../rules/returns/gstr';

/** One posted document with its items and tax, as read from the books. Amounts are minor units. */
export interface ReturnDocument {
  documentNo: string;
  kind: 'sales' | 'sales_return' | 'purchase' | 'purchase_return' | 'expense';
  date: string;
  partyName: string;
  buyerGstin: string | null;
  placeOfSupply: string | null;
  category: string;
  reverseCharge: boolean;
  items: ReturnItem[];
  /** The invoice a note corrects, which decides the note's table. */
  original?: { valueMinor: bigint; date: string };
  /** An earlier period's document cancelled in this one: it counts the other way. */
  cancelled?: boolean;
}

export interface ReturnItem {
  hsnCode: string | null;
  unitCode: string | null;
  quantity: string | null;
  rateBp: number;
  /** Null when the line had no tax code: nil, exempt and non-GST cannot be told apart. */
  rateClass: string | null;
  taxableMinor: bigint;
  /** Whether the supply moved between states. */
  interState: boolean;
  tax: Record<TaxHead, bigint>;
  /** Input tax that cannot be claimed. */
  blocked: bigint;
}

export interface Amounts {
  taxable: bigint;
  igst: bigint;
  cgst: bigint;
  sgst: bigint;
  cess: bigint;
}

export interface ReportRow extends Partial<Amounts> {
  [key: string]: string | number | bigint | null | undefined;
}

/** The rate class of what GST does not cover at all, such as petrol or alcohol for drinking. */
const NON_GST = 'out-of-scope';

const zero = (): Amounts => ({
  taxable: 0n,
  igst: 0n,
  cgst: 0n,
  sgst: 0n,
  cess: 0n,
});

const SALES = ['sales', 'sales_return'];
const RETURNS = ['sales_return', 'purchase_return'];
export const isOutward = (d: ReturnDocument) => SALES.includes(d.kind);
/** A cancellation undoes; a return takes away from what it corrects. */
const flip = (d: ReturnDocument) => (d.cancelled ? -1n : 1n);
const sign = (d: ReturnDocument) =>
  (RETURNS.includes(d.kind) ? -1n : 1n) * flip(d);

function add(to: Amounts, i: ReturnItem, by = 1n) {
  to.taxable += by * i.taxableMinor;
  to.igst += by * i.tax.igst;
  to.cgst += by * i.tax.cgst;
  to.sgst += by * i.tax.sgst;
  to.cess += by * i.tax.cess;
}

const taxOf = (i: ReturnItem) =>
  i.tax.igst + i.tax.cgst + i.tax.sgst + i.tax.cess;

const valueOf = (d: ReturnDocument) =>
  d.items.reduce((s, i) => s + i.taxableMinor + taxOf(i), 0n);

/** Rows keyed by the parts that tell them apart, amounts added up. */
function group(
  entries: ReadonlyArray<{
    key: Record<string, string | number | null>;
    item: ReturnItem;
    by: bigint;
  }>,
): ReportRow[] {
  const rows = new Map<string, ReportRow & Amounts>();
  for (const e of entries) {
    const id = JSON.stringify(e.key);
    const row = rows.get(id) ?? { ...e.key, ...zero() };
    add(row, e.item, e.by);
    rows.set(id, row);
  }
  return [...rows.values()];
}

/** The sales or purchase register: one row per document and rate. */
export function register(docs: readonly ReturnDocument[]): ReportRow[] {
  return group(
    docs.flatMap((d) =>
      d.items.map((item) => ({
        key: {
          date: d.date,
          documentNo: d.documentNo,
          kind: d.kind,
          party: d.partyName,
          gstin: d.buyerGstin,
          placeOfSupply: d.placeOfSupply,
          category: d.category,
          reverseCharge: d.reverseCharge ? 'Y' : 'N',
          rate: item.rateBp / 100,
        },
        item,
        by: sign(d),
      })),
    ),
  );
}

/** How a note is marked in the return: C takes value off an invoice, D adds to one. */
const noteType = (d: ReturnDocument) =>
  d.kind === 'sales_return' ? 'C' : d.original ? 'D' : null;

/** The GSTR-1 table a document belongs to. */
export function gstr1Section(
  d: ReturnDocument,
  b2cLargeAbove: bigint,
): 'b2b' | 'b2cl' | 'b2cs' | 'exp' | 'cdnr' | 'cdnur' {
  // A debit note names the invoice it adds to, a credit note the one it takes from.
  const note = d.kind === 'sales_return' || !!d.original;
  if (d.buyerGstin && !d.category.startsWith('export'))
    return note ? 'cdnr' : 'b2b';
  const value = note && d.original ? d.original.valueMinor : valueOf(d);
  const large = d.items.some((i) => i.interState) && value > b2cLargeAbove;
  if (d.category.startsWith('export')) return note ? 'cdnur' : 'exp';
  // A note against a large B2C invoice is listed; one against small B2C sales is netted off them.
  if (large) return note ? 'cdnur' : 'b2cl';
  return 'b2cs';
}

/** Table 13: the documents of each series, first to last, and how many. A series is all but the last digits. */
function documentsIssued(outward: readonly ReturnDocument[]): ReportRow[] {
  const series = new Map<
    string,
    { kind: string; from: string; to: string; count: number }
  >();
  for (const d of outward) {
    // One cancelled now was counted in the period it was issued in.
    if (d.cancelled || !d.documentNo) continue;
    const kind =
      d.kind === 'sales_return'
        ? 'credit note'
        : d.original
          ? 'debit note'
          : 'invoice';
    const id = `${kind}|${d.documentNo.replace(/\d+$/, '')}`;
    const at = series.get(id);
    if (!at)
      series.set(id, {
        kind,
        from: d.documentNo,
        to: d.documentNo,
        count: 1,
      });
    else {
      at.count += 1;
      if (byNumber(d.documentNo, at.from) < 0) at.from = d.documentNo;
      if (byNumber(d.documentNo, at.to) > 0) at.to = d.documentNo;
    }
  }
  return [...series.values()].map(({ kind, from, to, count }) => ({
    section: 'docs',
    category: kind,
    documentNo: from === to ? from : `${from} to ${to}`,
    quantity: String(count),
  }));
}

/** Numbers of one series in order, whether or not they are padded with zeros. */
const byNumber = (a: string, b: string) =>
  a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);

/** GSTR-1: listed invoices and notes, the B2C summary, and the HSN summary. */
export function gstr1(
  docs: readonly ReturnDocument[],
  b2cLargeAbove: (date: string) => bigint,
): ReportRow[] {
  const outward = docs.filter(isOutward);
  const listed: ReturnDocument[] = [];
  const small: ReturnDocument[] = [];
  const section = new Map<ReturnDocument, string>();
  for (const d of outward) {
    const s = gstr1Section(d, b2cLargeAbove(d.original?.date ?? d.date));
    section.set(d, s);
    (s === 'b2cs' ? small : listed).push(d);
  }
  const rows = group(
    listed.flatMap((d) =>
      d.items.map((item) => ({
        key: {
          section: section.get(d)!,
          gstin: d.buyerGstin,
          documentNo: d.documentNo,
          date: d.date,
          placeOfSupply: d.placeOfSupply,
          reverseCharge: d.reverseCharge ? 'Y' : 'N',
          category: d.category,
          noteType: noteType(d),
          rate: item.rateBp / 100,
        },
        item,
        by: flip(d),
      })),
    ),
  );
  const b2cs = group(
    small.flatMap((d) =>
      d.items.map((item) => ({
        key: {
          section: 'b2cs',
          placeOfSupply: d.placeOfSupply,
          rate: item.rateBp / 100,
        },
        item,
        by: sign(d),
      })),
    ),
  );
  // Table 8: supplies at home that bear no tax, by what kind they are and to whom.
  const nil = group(
    outward
      .filter((d) => d.category === 'domestic')
      .flatMap((d) =>
        d.items
          .filter((item) => item.rateBp === 0)
          .map((item) => ({
            key: {
              section: 'nil',
              category: item.rateClass ?? 'unclassified',
              supply: item.interState ? 'inter-state' : 'intra-state',
              buyer: d.buyerGstin ? 'registered' : 'unregistered',
            },
            item,
            by: sign(d),
          })),
      ),
  );
  const hsn = group(
    outward.flatMap((d) =>
      d.items.map((item) => ({
        key: {
          section: d.buyerGstin ? 'hsn_b2b' : 'hsn_b2c',
          hsn: item.hsnCode,
          unit: item.unitCode,
          rate: item.rateBp / 100,
        },
        item,
        by: sign(d),
      })),
    ),
  );
  const quantities = new Map<string, number>();
  for (const d of outward)
    for (const i of d.items) {
      const id = `${d.buyerGstin ? 'hsn_b2b' : 'hsn_b2c'}|${i.hsnCode}|${i.unitCode}|${i.rateBp / 100}`;
      quantities.set(
        id,
        (quantities.get(id) ?? 0) + Number(sign(d)) * Number(i.quantity ?? 0),
      );
    }
  return [
    ...rows,
    ...b2cs,
    ...nil,
    ...documentsIssued(outward),
    ...hsn.map((r) => ({
      ...r,
      quantity: (
        quantities.get(`${r.section}|${r.hsn}|${r.unit}|${r.rate}`) ?? 0
      ).toFixed(3),
    })),
  ];
}

/** Credit reversed or reclaimed in the period, already placed in its box. */
export type ItcEntry = { box: string; head: TaxHead; minor: bigint };

/** Which box of 4(A) a purchase's credit is shown in. Service codes (SAC) start with 99. */
const creditBox = (d: ReturnDocument, i: ReturnItem) =>
  d.category === 'import'
    ? i.hsnCode?.startsWith('99')
      ? '4(A)(2)'
      : '4(A)(1)'
    : d.reverseCharge
      ? '4(A)(3)'
      : '4(A)(5)';

/** GSTR-3B: the summary boxes, netted for returns. */
export function gstr3b(
  docs: readonly ReturnDocument[],
  itc: readonly ItcEntry[] = [],
): ReportRow[] {
  const box = new Map<string, Amounts>(
    [
      '3.1(a)',
      '3.1(b)',
      '3.1(c)',
      '3.1(d)',
      '3.1(e)',
      '4(A)(1)',
      '4(A)(2)',
      '4(A)(3)',
      '4(A)(5)',
      '4(B)(1)',
      '5 inter-state',
      '5 intra-state',
      'unclassified outward',
    ].map((b) => [b, zero()]),
  );
  const unregistered: Parameters<typeof group>[0][number][] = [];
  for (const d of docs) {
    for (const i of d.items) {
      const by = sign(d);
      const taxed = i.rateBp > 0;
      if (isOutward(d)) {
        const where =
          d.category !== 'domestic'
            ? '3.1(b)'
            : taxed
              ? '3.1(a)'
              : i.rateClass === NON_GST
                ? '3.1(e)'
                : i.rateClass
                  ? '3.1(c)'
                  : 'unclassified outward';
        add(box.get(where)!, i, by);
        if (where === '3.1(a)' && i.interState && !d.buyerGstin)
          unregistered.push({
            key: { box: '3.2', placeOfSupply: d.placeOfSupply },
            item: i,
            by,
          });
        continue;
      }
      if (d.reverseCharge) add(box.get('3.1(d)')!, i, by);
      if (!taxed) {
        add(box.get(i.interState ? '5 inter-state' : '5 intra-state')!, i, by);
        continue;
      }
      // All credit is shown as available; what cannot be claimed is then reversed, so net is 4(A) less 4(B).
      add(box.get(creditBox(d, i))!, i, by);
      if (i.blocked > 0n) add(box.get('4(B)(1)')!, i, by);
    }
  }
  for (const entry of itc) {
    const amounts = box.get(entry.box) ?? zero();
    amounts[entry.head] += entry.minor;
    box.set(entry.box, amounts);
  }
  return [
    ...[...box].map(([name, amounts]) => ({ box: name, ...amounts })),
    ...group(unregistered),
  ];
}

export const totalTax = (a: Partial<Amounts>) =>
  (a.igst ?? 0n) + (a.cgst ?? 0n) + (a.sgst ?? 0n) + (a.cess ?? 0n);

export type GstReportName =
  'sales-register' | 'purchase-register' | 'gstr1' | 'gstr3b';

export const GST_AMOUNTS = ['taxable', 'igst', 'cgst', 'sgst', 'cess'] as const;
const COLUMNS: Record<GstReportName, readonly string[]> = {
  'sales-register': [
    'date',
    'documentNo',
    'kind',
    'party',
    'gstin',
    'placeOfSupply',
    'category',
    'reverseCharge',
    'rate',
  ],
  'purchase-register': [
    'date',
    'documentNo',
    'kind',
    'party',
    'gstin',
    'placeOfSupply',
    'category',
    'reverseCharge',
    'rate',
  ],
  gstr1: [
    'section',
    'gstin',
    'documentNo',
    'date',
    'placeOfSupply',
    'reverseCharge',
    'category',
    'noteType',
    'supply',
    'buyer',
    'rate',
    'hsn',
    'unit',
    'quantity',
  ],
  gstr3b: ['box', 'placeOfSupply'],
};

export const gstReportColumns = (report: GstReportName): string[] => [
  ...COLUMNS[report],
  ...GST_AMOUNTS,
  'totalTax',
];
