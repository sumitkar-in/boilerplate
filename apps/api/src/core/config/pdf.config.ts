import { registerAs } from '@nestjs/config';

const int = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** PDF engine limits: what one document may hold before the engine refuses it. Defaults are declared here, once. */
export const pdfConfig = registerAs('pdf', () => ({
  /** Used when the request names no usable language. */
  defaultLocale: process.env.PDF_DEFAULT_LOCALE || 'en-IN',
  maxRows: int('PDF_MAX_ROWS', 20_000),
  maxCellChars: int('PDF_MAX_CELL_CHARS', 2_000),
  maxBlocks: int('PDF_MAX_BLOCKS', 500),
  maxPages: int('PDF_MAX_PAGES', 300),
  /** Brand logos are stored as data URLs by the branding screen, which allows 512 KB. */
  maxLogoBytes: int('PDF_MAX_LOGO_BYTES', 524_288),
}));

export type PdfConfig = ReturnType<typeof pdfConfig>;
