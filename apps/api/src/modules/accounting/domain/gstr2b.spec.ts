import { documentKey, matchGstr2b, parseGstr2b } from './gstr2b';

const toMinor = (t: string) =>
  BigInt(Math.round(Number(t.replace(/,/g, '')) * 100));
const header =
  'supplierGstin,documentType,documentNo,documentDate,taxable,igst,cgst,sgst,cess'.split(
    ',',
  );
const row = (no: string, taxable = '1,000.00', date = '2026-04-05') => [
  '29ABCDE1234F1Z5',
  'invoice',
  no,
  date,
  taxable,
  '0',
  '90',
  '90',
  '',
];
const parse = (...rows: string[][]) => parseGstr2b([header, ...rows], toMinor);
const tolerance = { minor: 100n, days: 0 };

describe('GSTR-2B', () => {
  it('reads rows and refuses bad ones with the line number', () => {
    const [line] = parse(row('INV/001'));
    expect(line.taxableMinor).toBe(100000n);
    expect(line.itcAvailable).toBe(true);
    expect(() => parse(row('A'), row('a'))).toThrow('Line 3');
    expect(() => parse(row('A', 'x'))).toThrow('not an amount');
    expect(() => parse(row('A', '1', '2026-02-30'))).toThrow('documentDate');
    expect(() => parseGstr2b([['supplierGstin']], toMinor)).toThrow(
      'Missing columns',
    );
  });

  it('matches on number ignoring punctuation, within the tolerance', () => {
    expect(documentKey('inv/00-1')).toBe('INV001');
    const books = parse(row('INV-001', '1000.50'), row('B2'), row('ONLY-US'));
    const statement = parse(row('inv 001'), row('B2', '900'), row('ONLY-THEM'));
    const result = matchGstr2b(books, statement, tolerance);
    expect(result.map((r) => r.status)).toEqual([
      'matched',
      'mismatched',
      'only_2b',
      'only_books',
    ]);
    expect(result[1].differences).toEqual(['taxable']);
  });
});
