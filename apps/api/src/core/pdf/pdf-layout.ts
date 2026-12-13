import type { PdfCell, PdfColumn, PdfLimits, PdfDocument } from './pdf.types';

/** A document the engine refuses; the service maps it to 400 (broken) or 413 (too large). */
export class PdfDocumentError extends Error {
  constructor(
    message: string,
    readonly tooLarge = false,
  ) {
    super(message);
  }
}

/** Page sizes in points (1/72 inch). The receipt is 80 mm wide; its height is only a page, it flows on. */
export const PAGE_SIZES = {
  A4: { width: 595.28, height: 841.89, margin: 36 },
  A5: { width: 419.53, height: 595.28, margin: 30 },
  receipt: { width: 226.77, height: 841.89, margin: 10 },
} as const;

export function pageGeometry(doc: Pick<PdfDocument, 'size' | 'orientation'>) {
  const base = PAGE_SIZES[doc.size ?? 'A4'];
  const flip = doc.orientation === 'landscape' && doc.size !== 'receipt';
  return {
    width: flip ? base.height : base.width,
    height: flip ? base.width : base.height,
    margin: base.margin,
  };
}

/**
 * Splits `total` points across columns by weight so the widths add up to exactly `total`
 * (largest remainder on hundredths of a point), whatever the weights.
 */
export function columnWidths(
  columns: ReadonlyArray<Pick<PdfColumn, 'weight'>>,
  total: number,
): number[] {
  const weights = columns.map((c) => (c.weight && c.weight > 0 ? c.weight : 1));
  const sum = weights.reduce((s, w) => s + w, 0);
  const units = Math.round(total * 100);
  const raw = weights.map((w) => (units * w) / sum);
  const floors = raw.map(Math.floor);
  let left = units - floors.reduce((s, x) => s + x, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors.map((u) => u / 100);
}

/** Money for people: `INR 1,23,456.00`, exact for any size because the digits are never a float. */
export function formatMoney(
  minor: string,
  currencyCode: string,
  exponent: number,
  locale: string,
): string {
  if (!/^-?\d+$/.test(minor))
    throw new PdfDocumentError(`"${minor}" is not an amount in minor units`);
  const negative = minor.startsWith('-');
  const digits = (negative ? minor.slice(1) : minor).padStart(
    exponent + 1,
    '0',
  );
  const major =
    exponent === 0
      ? digits
      : `${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`;
  const text = new Intl.NumberFormat(locale, {
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(major as unknown as number);
  return `${negative ? '-' : ''}${currencyCode} ${text}`;
}

/** C0 and C1 controls (except tab-free line breaks), zero-width marks, line and paragraph separators, BOM. */
/* eslint-disable no-control-regex */
const CONTROL_CHARS = new RegExp(
  '[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u2028\\u2029\\uFEFF]',
  'g',
);
/* eslint-enable no-control-regex */

/** Control characters out, line breaks kept, runs of blanks left alone; the cell is cut at the limit. */
export function cleanText(text: string, maxChars: number): string {
  const stripped = text.replace(CONTROL_CHARS, '');
  return stripped.length > maxChars
    ? `${stripped.slice(0, maxChars - 1)}…`
    : stripped;
}

/** Replaces what the font cannot draw with `?`, so a stray glyph never breaks a document. */
export function drawable(
  text: string,
  hasGlyph: (codePoint: number) => boolean,
): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    out += cp === 10 || cp === 32 || hasGlyph(cp) ? ch : '?';
  }
  return out;
}

export interface CellContext {
  locale: string;
  exponentOf: (currency: string) => number;
  maxChars: number;
}

export function cellText(cell: PdfCell | undefined, ctx: CellContext): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell))
      throw new PdfDocumentError('A number is not finite');
    return new Intl.NumberFormat(ctx.locale).format(cell);
  }
  if (typeof cell === 'string') return cleanText(cell, ctx.maxChars);
  return formatMoney(
    cell.money.minor,
    cell.money.currency,
    ctx.exponentOf(cell.money.currency),
    ctx.locale,
  );
}

/** Money and numbers read best against the right edge unless the column says otherwise. */
export const defaultAlign = (cell: PdfCell | undefined) =>
  typeof cell === 'number' || (cell && typeof cell === 'object')
    ? ('right' as const)
    : ('left' as const);

/**
 * Which page each table row lands on. Row heights are measured first, so a page never starts with a lone
 * header and a row is never cut in half: a row that does not fit moves whole to the next page. `firstSpace`
 * is what is left on the page the table starts on; `nextSpace` is a full page below the page header and the
 * repeated table header. A row taller than a whole page is placed alone (it will overflow, not loop).
 */
export function paginateRows(
  heights: readonly number[],
  firstSpace: number,
  nextSpace: number,
): number[] {
  const pages: number[] = [];
  let page = 0;
  let space = firstSpace;
  let used = 0;
  for (const h of heights) {
    const fresh = used === 0 && space === nextSpace;
    if (h > space && !fresh) {
      page += 1;
      space = nextSpace;
      used = 0;
    }
    pages.push(page);
    space -= h;
    used += 1;
  }
  return pages;
}

export function checkDocument(doc: PdfDocument, limits: PdfLimits): void {
  if (!doc.title.trim()) throw new PdfDocumentError('A document needs a title');
  if (doc.blocks.length > limits.maxBlocks)
    throw new PdfDocumentError('The document has too many blocks', true);
  let rows = 0;
  for (const b of doc.blocks) {
    if (b.type !== 'table') continue;
    if (b.columns.length === 0)
      throw new PdfDocumentError('A table needs at least one column');
    if (b.columns.length > 14)
      throw new PdfDocumentError('A table has at most 14 columns');
    rows += b.rows.length + (b.footerRows?.length ?? 0);
  }
  if (rows > limits.maxRows)
    throw new PdfDocumentError(
      `The document has ${rows} rows; narrow the report (the limit is ${limits.maxRows})`,
      true,
    );
}
