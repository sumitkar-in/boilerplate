import type { TaxHead } from '../rules/returns/gstr';
import type { ReturnDocument } from './gst-returns';
import { isGstin } from '../../../core/common/gstin';
/** GSTR-2B rows from our own CSV or XLSX columns, and their match against purchases in the books. */
export const GSTR2B_COLUMNS = [
  'supplierGstin',
  'documentType',
  'documentNo',
  'documentDate',
  'taxable',
  'igst',
  'cgst',
  'sgst',
  'cess',
  'itcAvailable',
] as const;

export const GSTR2B_TYPES = ['invoice', 'credit_note', 'debit_note'] as const;
export type Gstr2bType = (typeof GSTR2B_TYPES)[number];

export interface Gstr2bDocument {
  supplierGstin: string;
  documentType: Gstr2bType;
  documentNo: string;
  documentDate: string;
  taxableMinor: bigint;
  igstMinor: bigint;
  cgstMinor: bigint;
  sgstMinor: bigint;
  cessMinor: bigint;
}

export class Gstr2bError extends Error {}

/** Punctuation, spacing and case do not tell two document numbers apart. */
export const documentKey = (no: string) =>
  no.toUpperCase().replace(/[^A-Z0-9]/g, '');

const AMOUNT = /^-?[\d,]+(\.\d+)?$/;

export type ParsedLine = Gstr2bDocument & { itcAvailable: boolean };

/** `toMinor` reads an amount in the books' currency. Every problem is reported with its line. */
export function parseGstr2b(
  rows: string[][],
  toMinor: (text: string) => bigint,
): ParsedLine[] {
  const [header = [], ...body] = rows;
  const at = new Map(header.map((h, i) => [h.trim().toLowerCase(), i]));
  const missing = GSTR2B_COLUMNS.filter(
    (c) => c !== 'itcAvailable' && !at.has(c.toLowerCase()),
  );
  if (missing.length)
    throw new Gstr2bError(`Missing columns: ${missing.join(', ')}`);
  const seen = new Set<string>();
  const out: ParsedLine[] = [];
  body.forEach((row, index) => {
    if (row.every((cell) => !cell.trim())) return;
    const fail = (why: string): never => {
      throw new Gstr2bError(`Line ${index + 2}: ${why}`);
    };
    const read = (name: (typeof GSTR2B_COLUMNS)[number]) =>
      (row[at.get(name.toLowerCase()) ?? -1] ?? '').trim();
    const amount = (name: (typeof GSTR2B_COLUMNS)[number]) => {
      const text = read(name) || '0';
      if (!AMOUNT.test(text)) fail(`${name} is not an amount`);
      const minor = toMinor(text);
      return minor < 0n ? fail(`${name} cannot be negative`) : minor;
    };
    const supplierGstin = read('supplierGstin').toUpperCase();
    if (!isGstin(supplierGstin)) fail('supplierGstin is not a GSTIN');
    const documentType = read('documentType').toLowerCase() as Gstr2bType;
    if (!GSTR2B_TYPES.includes(documentType))
      fail(`documentType must be one of ${GSTR2B_TYPES.join(', ')}`);
    const documentNo = read('documentNo');
    if (!documentKey(documentNo) || documentNo.length > 64)
      fail('documentNo is empty or too long');
    const documentDate = read('documentDate');
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(documentDate) ||
      new Date(`${documentDate}T00:00:00Z`).toISOString().slice(0, 10) !==
        documentDate
    )
      fail('documentDate must be YYYY-MM-DD');
    const key = `${supplierGstin}|${documentType}|${documentKey(documentNo)}`;
    if (seen.has(key)) fail('the same document is listed twice');
    seen.add(key);
    out.push({
      supplierGstin,
      documentType,
      documentNo,
      documentDate,
      taxableMinor: amount('taxable'),
      igstMinor: amount('igst'),
      cgstMinor: amount('cgst'),
      sgstMinor: amount('sgst'),
      cessMinor: amount('cess'),
      itcAvailable: !['no', 'n', 'false'].includes(
        read('itcAvailable').toLowerCase(),
      ),
    });
  });
  return out;
}

export type MatchStatus = 'matched' | 'mismatched' | 'only_books' | 'only_2b';
export type Difference = 'date' | 'taxable' | 'tax';
export interface Match {
  status: MatchStatus;
  differences: Difference[];
  books?: Gstr2bDocument;
  statement?: ParsedLine;
}

const tax = (d: Gstr2bDocument) =>
  d.igstMinor + d.cgstMinor + d.sgstMinor + d.cessMinor;
const apart = (a: bigint, b: bigint) => (a > b ? a - b : b - a);
const days = (a: string, b: string) =>
  Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const matchKey = (d: Gstr2bDocument) =>
  `${d.supplierGstin}|${d.documentType}|${documentKey(d.documentNo)}`;

export function matchGstr2b(
  books: Gstr2bDocument[],
  statement: ParsedLine[],
  tolerance: { minor: bigint; days: number },
): Match[] {
  const open = new Map<string, Gstr2bDocument[]>();
  for (const b of books) {
    const list = open.get(matchKey(b));
    if (list) list.push(b);
    else open.set(matchKey(b), [b]);
  }
  const out: Match[] = statement.map((s) => {
    const b = open.get(matchKey(s))?.shift();
    if (!b) return { status: 'only_2b', differences: [], statement: s };
    const differences: Difference[] = [];
    if (days(b.documentDate, s.documentDate) > tolerance.days)
      differences.push('date');
    if (apart(b.taxableMinor, s.taxableMinor) > tolerance.minor)
      differences.push('taxable');
    if (apart(tax(b), tax(s)) > tolerance.minor) differences.push('tax');
    return {
      status: differences.length ? 'mismatched' : 'matched',
      differences,
      books: b,
      statement: s,
    };
  });
  for (const rest of open.values())
    for (const b of rest)
      out.push({ status: 'only_books', differences: [], books: b });
  return out;
}

/** What names a document on both sides: its supplier, whether it is a note, and its number. */
export const documentId = (d: {
  supplierGstin: string;
  documentType: string;
  documentNo: string;
}) => `${d.supplierGstin}|${d.documentType}|${documentKey(d.documentNo)}`;

/**
 * Credit of the invoices in the books that no imported statement offers. It can be taken once the supplier files
 * them. A credit note always reduces credit, whether or not the supplier has filed it. Credit already given back,
 * by document, is out of the books' credit and so is not held a second time.
 */
export function heldCredit(
  books: readonly ReturnDocument[],
  offered: ReadonlySet<string>,
  givenBack: ReadonlyMap<string, Record<TaxHead, bigint>> = new Map(),
): Record<TaxHead, bigint> {
  const held = { igst: 0n, cgst: 0n, sgst: 0n, cess: 0n };
  for (const d of books) {
    if (d.reverseCharge || d.kind === 'purchase_return' || !d.buyerGstin)
      continue;
    const id = documentId({
      supplierGstin: d.buyerGstin,
      documentType: 'invoice',
      documentNo: d.documentNo,
    });
    if (offered.has(id)) continue;
    const back = givenBack.get(id);
    for (const head of ['igst', 'cgst', 'sgst', 'cess'] as const) {
      const claimed = d.items
        .filter((i) => i.blocked === 0n)
        .reduce((sum, i) => sum + i.tax[head], 0n);
      const left = claimed - (back?.[head] ?? 0n);
      if (left > 0n) held[head] += left;
    }
  }
  return held;
}
