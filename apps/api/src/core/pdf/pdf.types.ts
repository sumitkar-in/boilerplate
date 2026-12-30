/**
 * The document model every module prints through (ADR 0102). A module describes WHAT to print as plain data;
 * the engine decides how it looks. There is no HTML, no URL and no script in it: nothing here can make the
 * server fetch anything or run anything.
 */

/** A table cell: text, a number, or money in minor units that the engine formats for the document's locale. */
export type PdfCell =
  string | number | null | { money: { minor: string; currency: string } };

export type PdfAlign = 'left' | 'right' | 'center';

export interface PdfColumn {
  key: string;
  header: string;
  align?: PdfAlign;
  /** Share of the table width; columns with no weight count as 1. */
  weight?: number;
}

export type PdfBlock =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string; align?: PdfAlign; muted?: boolean }
  | {
      type: 'keyValues';
      rows: Array<{ label: string; value: PdfCell }>;
      columns?: 1 | 2;
    }
  | {
      type: 'table';
      columns: PdfColumn[];
      rows: Array<Record<string, PdfCell>>;
      /** How to draw each body row, by position: `bold` for a group or subtotal. Missing means normal. */
      rowStyles?: Array<'normal' | 'bold'>;
      /** Rows after the body, such as a total, drawn bold. */
      footerRows?: Array<Record<string, PdfCell>>;
      /** Shown instead of the table when there are no rows. */
      emptyText?: string;
    }
  | {
      type: 'totals';
      rows: Array<{ label: string; value: PdfCell; strong?: boolean }>;
    }
  | { type: 'spacer'; height?: number }
  | { type: 'pageBreak' }
  /** Room to sign, with a verified PNG or JPEG of the signature when there is one. */
  | { type: 'signature'; image?: Buffer; name?: string | null }
  /** A PNG or JPEG the server made itself, such as a QR code, in a square of `size` points. */
  | { type: 'image'; image: Buffer; size: number; caption?: string };

/** `receipt` is an 80 mm till roll; it ignores orientation. */
export type PdfPageSize = 'A4' | 'A5' | 'receipt';

export interface PdfDocument {
  title: string;
  subtitle?: string;
  /** BCP 47 tag used for numbers and dates, for example `en-IN`. */
  locale: string;
  size?: PdfPageSize;
  orientation?: 'portrait' | 'landscape';
  blocks: PdfBlock[];
  /** A line above the page footer, such as "This is a computer generated document". */
  footerNote?: string;
  /** A till roll carries the logo only when asked. */
  receiptLogo?: boolean;
  /** Large faint text across each page, such as RETURNED or DRAFT. */
  watermark?: string;
  /** The branch whose company prints this; none is the main company. */
  branchId?: string | null;
  /** The issuing company where it was fixed when the record was made (null: the main one). Wins over the branch. */
  entityId?: string | null;
  /** The company name as it was when the document was made. */
  issuerName?: string;
  /** The file name offered on download, without the extension. */
  fileName?: string;
}

/** Who is printing: the company block at the top of every page. Filled from the tenant by `PdfService`. */
export interface PdfBrand {
  name: string;
  /** Address, tax numbers and contact lines, in the order to print them. */
  lines: string[];
  /** `#rrggbb`. */
  color: string;
  /** A PNG or JPEG, already verified. */
  logo?: Buffer;
}

export interface PdfLimits {
  maxRows: number;
  maxCellChars: number;
  maxBlocks: number;
  maxPages: number;
}
