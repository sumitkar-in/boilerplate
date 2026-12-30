import {
  gstr1,
  gstr3b,
  register,
  type ReportRow,
  type ReturnDocument,
  type ReturnItem,
} from './gst-returns';

const item = (
  taxable: bigint,
  interState: boolean,
  over: Partial<ReturnItem> = {},
): ReturnItem => {
  const tax = (taxable * 18n) / 100n;
  return {
    hsnCode: '8471',
    unitCode: 'NOS',
    quantity: '1',
    rateBp: 1800,
    rateClass: 'standard',
    taxableMinor: taxable,
    interState,
    tax: interState
      ? { igst: tax, cgst: 0n, sgst: 0n, cess: 0n }
      : { igst: 0n, cgst: tax / 2n, sgst: tax / 2n, cess: 0n },
    blocked: 0n,
    ...over,
  };
};
const doc = (
  documentNo: string,
  kind: ReturnDocument['kind'],
  items: ReturnItem[],
  over: Partial<ReturnDocument> = {},
): ReturnDocument => ({
  documentNo,
  kind,
  date: '2026-11-05',
  partyName: 'P',
  buyerGstin: null,
  placeOfSupply: '27',
  category: 'domestic',
  reverseCharge: false,
  items,
  ...over,
});

const GSTIN = '29ABCDE1234F1ZW';
const period = [
  doc('S1', 'sales', [item(100_000n, false)], { buyerGstin: GSTIN }),
  doc('S2', 'sales', [item(20_000_000n, true)], { placeOfSupply: '29' }),
  doc('S3', 'sales', [item(50_000n, false)]),
  doc('CN1', 'sales_return', [item(10_000n, false)]),
  doc(
    'E1',
    'sales',
    [
      item(70_000n, true, {
        rateBp: 0,
        tax: { igst: 0n, cgst: 0n, sgst: 0n, cess: 0n },
      }),
    ],
    { category: 'export_without_tax', placeOfSupply: null },
  ),
  doc('P1', 'purchase', [item(40_000n, false)]),
  doc('RC1', 'expense', [item(30_000n, false)], { reverseCharge: true }),
  doc('DN1', 'purchase_return', [item(10_000n, false)], {
    reverseCharge: true,
  }),
  doc('OLD', 'sales', [item(5_000n, false, { rateBp: 0, rateClass: null })]),
];
const large = () => 10_000_000n;
const find = (rows: ReportRow[], key: string, value: string) =>
  rows.filter((r) => r[key] === value);

describe('GST returns', () => {
  it('puts each document in its GSTR-1 table', () => {
    const rows = gstr1(period, large);
    expect(find(rows, 'section', 'b2b')[0].documentNo).toBe('S1');
    expect(find(rows, 'section', 'b2cl')[0].documentNo).toBe('S2');
    expect(find(rows, 'section', 'exp')[0].taxable).toBe(70_000n);
    // Small B2C is one net row per state and rate: 50000 less the 10000 note.
    const small = find(rows, 'section', 'b2cs').find((r) => r.rate === 18);
    expect(small?.taxable).toBe(40_000n);
    expect(find(rows, 'section', 'hsn_b2b')[0].quantity).toBe('1.000');
  });

  it('nets the GSTR-3B boxes', () => {
    const rows = gstr3b(period);
    const box = (name: string) => find(rows, 'box', name)[0];
    expect(box('3.1(a)').taxable).toBe(20_140_000n);
    expect(box('3.1(a)').igst).toBe(3_600_000n);
    expect(box('3.1(a)').cgst).toBe(12_600n);
    expect(box('3.1(b)').taxable).toBe(70_000n);
    expect(box('3.1(d)').taxable).toBe(20_000n);
    expect(box('4(A)(3)').cgst).toBe(1_800n);
    expect(box('4(A)(5)').sgst).toBe(3_600n);
    expect(box('unclassified outward').taxable).toBe(5_000n);
    expect(box('3.2').igst).toBe(3_600_000n);
  });

  it('files a small note against a large B2C invoice with it', () => {
    const note = doc('CN2', 'sales_return', [item(1_000n, true)], {
      original: { valueMinor: 23_600_000n, date: '2026-11-01' },
    });
    expect(gstr1([note], large)[0].section).toBe('cdnur');
  });

  it('lists a debit note beside credit notes, and adds a small one to B2C sales', () => {
    const original = { valueMinor: 118_000n, date: '2026-11-01' };
    const items = [item(5_000n, false)];
    const add = doc('SI9', 'sales', items, { buyerGstin: GSTIN, original });
    expect(gstr1([add], large)[0]).toMatchObject({
      section: 'cdnr',
      noteType: 'D',
      taxable: 5_000n,
    });
    const small = doc('SI10', 'sales', items, { original });
    expect(gstr1([small], large)[0]).toMatchObject({
      section: 'b2cs',
      taxable: 5_000n,
    });
  });

  it('sums what bears no tax by kind, and tells non-GST from exempt', () => {
    const untaxed = (rateClass: string, interState = false) =>
      item(1_000n, interState, {
        rateBp: 0,
        rateClass,
        tax: { igst: 0n, cgst: 0n, sgst: 0n, cess: 0n },
      });
    const docs = [
      doc('N1', 'sales', [untaxed('exempt'), untaxed('out-of-scope')]),
      doc('N2', 'sales', [untaxed('exempt')], { buyerGstin: GSTIN }),
      doc('N3', 'sales_return', [untaxed('exempt')]),
    ];
    const nil = find(gstr1(docs, large), 'section', 'nil');
    expect(nil).toHaveLength(3);
    expect(
      nil.find((r) => r.category === 'exempt' && r.buyer === 'registered'),
    ).toMatchObject({ taxable: 1_000n, supply: 'intra-state' });
    expect(
      nil.find((r) => r.category === 'exempt' && r.buyer === 'unregistered'),
    ).toMatchObject({ taxable: 0n });
    const boxes = gstr3b(docs);
    expect(find(boxes, 'box', '3.1(c)')[0].taxable).toBe(1_000n);
    expect(find(boxes, 'box', '3.1(e)')[0].taxable).toBe(1_000n);
  });

  it('counts the documents issued in each series', () => {
    const docs = ['SI/9', 'SI/10', 'SI/8'].map((no) =>
      doc(no, 'sales', [item(100n, false)]),
    );
    const issued = find(
      gstr1([...docs, doc('CN/1', 'sales_return', [item(1n, false)])], large),
      'section',
      'docs',
    );
    expect(issued).toEqual([
      {
        section: 'docs',
        category: 'invoice',
        documentNo: 'SI/8 to SI/10',
        quantity: '3',
      },
      {
        section: 'docs',
        category: 'credit note',
        documentNo: 'CN/1',
        quantity: '1',
      },
    ]);
  });

  it('puts credit on imports in its own boxes', () => {
    const bought = (hsnCode: string) =>
      doc('I1', 'purchase', [item(1_000n, true, { hsnCode })], {
        category: 'import',
        reverseCharge: true,
      });
    const boxes = gstr3b([bought('8471'), bought('998314')]);
    expect(find(boxes, 'box', '4(A)(1)')[0].igst).toBe(180n);
    expect(find(boxes, 'box', '4(A)(2)')[0].igst).toBe(180n);
    expect(find(boxes, 'box', '4(A)(3)')[0].igst).toBe(0n);
  });

  it('shows blocked credit as available and then reversed', () => {
    const rows = gstr3b([
      doc('B1', 'purchase', [item(10_000n, false, { blocked: 1_800n })]),
    ]);
    expect(find(rows, 'box', '4(A)(5)')[0].cgst).toBe(900n);
    expect(find(rows, 'box', '4(B)(1)')[0].cgst).toBe(900n);
  });

  it('takes a cancelled earlier invoice off this period', () => {
    const rows = gstr3b([
      doc('S9', 'sales', [item(10_000n, false)], { cancelled: true }),
    ]);
    expect(find(rows, 'box', '3.1(a)')[0].taxable).toBe(-10_000n);
  });

  it('signs returns negative in the register', () => {
    expect(find(register(period), 'documentNo', 'CN1')[0].taxable).toBe(
      -10_000n,
    );
  });
});
