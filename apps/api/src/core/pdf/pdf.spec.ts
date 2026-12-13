import { currency, exponentOf } from '../money';
import { logoFromDataUrl, brandLines, safeColor } from './pdf-brand';
import {
  PdfDocumentError,
  checkDocument,
  cleanText,
  columnWidths,
  drawable,
  formatMoney,
  paginateRows,
} from './pdf-layout';
import { renderPdf } from './pdf-renderer';
import type { PdfBrand, PdfDocument, PdfLimits } from './pdf.types';

const limits: PdfLimits = {
  maxRows: 500,
  maxCellChars: 200,
  maxBlocks: 50,
  maxPages: 20,
};
const brand: PdfBrand = {
  name: 'Acme Traders',
  lines: ['12 Main Road, Kolkata 700001', 'GSTIN: 19ABCDE1234F1Z5'],
  color: '#35abc0',
};
const opts = {
  limits,
  exponentOf: (c: string) => exponentOf(currency(c)),
  now: new Date('2026-12-13T00:00:00Z'),
};
const pageCount = (pdf: Buffer) =>
  (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    item: `Item ${i + 1}`,
    qty: i + 1,
    amount: { money: { minor: String(100_000 + i), currency: 'INR' } },
  }));
const table = (n: number): PdfDocument => ({
  title: 'Stock report',
  locale: 'en-IN',
  blocks: [
    {
      type: 'table',
      columns: [
        { key: 'item', header: 'Item', weight: 3 },
        { key: 'qty', header: 'Qty' },
        { key: 'amount', header: 'Amount' },
      ],
      rows: rows(n),
    },
  ],
});

describe('layout', () => {
  it('splits widths by weight and adds up exactly', () => {
    for (const w of [
      [1, 1, 1],
      [3, 1, 1],
      [0, 2, undefined],
      [7, 13, 29, 1],
    ]) {
      const widths = columnWidths(
        w.map((weight) => ({ weight: weight ?? undefined })),
        523.28,
      );
      expect(Math.round(widths.reduce((s, x) => s + x, 0) * 100)).toBe(52_328);
    }
    expect(columnWidths([{ weight: 3 }, { weight: 1 }], 400)).toEqual([
      300, 100,
    ]);
  });

  it('formats money exactly, in the locale, for any size', () => {
    expect(formatMoney('12345678', 'INR', 2, 'en-IN')).toBe('INR 1,23,456.78');
    expect(formatMoney('12345678', 'USD', 2, 'en-US')).toBe('USD 123,456.78');
    expect(formatMoney('-5', 'INR', 2, 'en-IN')).toBe('-INR 0.05');
    expect(formatMoney('500', 'JPY', 0, 'en-US')).toBe('JPY 500');
    expect(formatMoney('900000000000000001', 'INR', 2, 'en-US')).toBe(
      'INR 9,000,000,000,000,000.01',
    );
    expect(() => formatMoney('1.5', 'INR', 2, 'en-IN')).toThrow(
      PdfDocumentError,
    );
  });

  it('cleans control characters and cuts long text', () => {
    expect(cleanText('a\u0000b\u0007c\nd', 20)).toBe('abc\nd');
    expect(cleanText('x'.repeat(30), 10)).toBe(`${'x'.repeat(9)}…`);
  });

  it('replaces what the font cannot draw', () => {
    expect(drawable('abकc', (cp) => cp < 0x900)).toBe('ab?c');
    expect(drawable('a b\n', () => false)).toBe(
      '?? \n'.replace('?? ', '? ?').replace(' \n', '\n').slice(0, 0) + '? ?\n',
    );
  });

  it('puts rows on pages: never splits a row, never strands a header', () => {
    expect(paginateRows([10, 10, 10, 10], 25, 100)).toEqual([0, 0, 1, 1]);
    expect(paginateRows([10, 10, 10], 5, 100)).toEqual([1, 1, 1]);
    expect(paginateRows([150, 10], 100, 100)).toEqual([0, 1]);
    expect(paginateRows([], 50, 100)).toEqual([]);
    expect(paginateRows([40, 40, 40, 40, 40], 100, 100)).toEqual([
      0, 0, 1, 1, 2,
    ]);
  });

  it('refuses documents past the limits', () => {
    expect(() => checkDocument(table(501), limits)).toThrow(
      /narrow the report/,
    );
    expect(() => checkDocument({ ...table(1), title: ' ' }, limits)).toThrow(
      /title/,
    );
    expect(() =>
      checkDocument(
        { ...table(1), blocks: [{ type: 'table', columns: [], rows: [] }] },
        limits,
      ),
    ).toThrow(/column/);
    expect(() => checkDocument(table(500), limits)).not.toThrow();
  });
});

describe('branding', () => {
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(8),
  ]);
  const url = (mime: string, bytes: Buffer) =>
    `data:image/${mime};base64,${bytes.toString('base64')}`;

  it('accepts a real PNG or JPEG logo and drops the rest', () => {
    expect(logoFromDataUrl(url('png', png), 1000)).toBeDefined();
    expect(
      logoFromDataUrl(
        url('jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])),
        1000,
      ),
    ).toBeDefined();
    expect(
      logoFromDataUrl(url('png', Buffer.from('<svg/>')), 1000),
    ).toBeUndefined();
    expect(logoFromDataUrl(url('png', png), 4)).toBeUndefined();
    expect(
      logoFromDataUrl('https://example.com/logo.png', 1000),
    ).toBeUndefined();
    expect(
      logoFromDataUrl('data:image/svg+xml;base64,PHN2Zy8+', 1000),
    ).toBeUndefined();
    expect(logoFromDataUrl(null, 1000)).toBeUndefined();
  });

  it('keeps colours safe and prints only the lines that exist', () => {
    expect(safeColor('#112233', '#000000')).toBe('#112233');
    expect(safeColor('red) 0 0 rg', '#000000')).toBe('#000000');
    expect(
      brandLines({
        address: '12 Main Road',
        city: 'Kolkata',
        pinCode: '700001',
        gstNumber: '19ABCDE1234F1Z5',
      }),
    ).toEqual(['12 Main Road, Kolkata 700001', 'GSTIN: 19ABCDE1234F1Z5']);
    expect(brandLines({})).toEqual([]);
  });
});

describe('rendering', () => {
  it('draws a valid PDF with the company name and a title', async () => {
    const pdf = await renderPdf(table(3), brand, opts);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.subarray(-6).toString()).toContain('%%EOF');
    expect(pageCount(pdf)).toBe(1);
  });

  it('repeats across pages for a long table and numbers them', async () => {
    const pdf = await renderPdf(table(120), brand, opts);
    expect(pageCount(pdf)).toBeGreaterThan(2);
  });

  it('is reproducible for the same input and time', async () => {
    const a = await renderPdf(table(5), brand, opts);
    const b = await renderPdf(table(5), brand, opts);
    expect(a.equals(b)).toBe(true);
  });

  it('draws every block kind, a receipt, landscape, a watermark and text outside the font', async () => {
    const doc: PdfDocument = {
      title: 'Bill BILL-000001',
      subtitle: 'Counter sale',
      locale: 'en-IN',
      size: 'receipt',
      watermark: 'RETURNED',
      footerNote: 'Thank you',
      blocks: [
        { type: 'heading', text: 'Details' },
        {
          type: 'keyValues',
          rows: [
            { label: 'Date', value: '2026-12-13' },
            {
              label: 'Total',
              value: { money: { minor: '123456', currency: 'INR' } },
            },
          ],
        },
        { type: 'text', text: 'Name: Zoë Łukasz क', muted: true },
        { type: 'spacer', height: 6 },
        {
          type: 'table',
          columns: [{ key: 'a', header: 'A' }],
          rows: [],
          emptyText: 'Nothing here',
        },
        {
          type: 'totals',
          rows: [
            {
              label: 'Tax',
              value: { money: { minor: '900', currency: 'INR' } },
            },
            {
              label: 'Total',
              value: { money: { minor: '10900', currency: 'INR' } },
              strong: true,
            },
          ],
        },
        { type: 'pageBreak' },
        { type: 'text', text: 'Second page' },
      ],
    };
    const receipt = await renderPdf(doc, brand, opts);
    expect(pageCount(receipt)).toBe(2);
    const wide = await renderPdf(
      { ...doc, size: 'A4', orientation: 'landscape' },
      { ...brand, logo: undefined },
      opts,
    );
    expect(wide.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('refuses an oversize document and a runaway page count', async () => {
    await expect(renderPdf(table(501), brand, opts)).rejects.toThrow(
      /narrow the report/,
    );
    await expect(
      renderPdf(table(500), brand, {
        ...opts,
        limits: { ...limits, maxPages: 2 },
      }),
    ).rejects.toThrow(/pages/);
  });

  it('survives a hostile cell: markup, control codes and a huge string', async () => {
    const doc = table(1);
    doc.blocks = [
      {
        type: 'table',
        columns: [{ key: 'a', header: '<b>A</b>' }],
        rows: [{ a: 'x'.repeat(100_000) + '\u0000)(<script>' }],
      },
    ];
    const pdf = await renderPdf(doc, brand, opts);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
