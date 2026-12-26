import { minorToDecimal } from '@boilerplate/contracts';

/** Money stays in minor units until it is written, so no format rounds it. */
export type ExportCell =
  string | null | { money: { minor: string; currency: string } };

export interface ExportTable {
  title: string;
  /** The dates the figures cover. */
  subtitle?: string;
  columns: Array<{
    key: string;
    header: string;
    money?: boolean;
    /** Left out of the PDF, which holds fewer columns than a spreadsheet. */
    wideOnly?: boolean;
  }>;
  rows: Array<Record<string, ExportCell>>;
}

/** The cell as text: money as a plain decimal in the currency's own places. */
export const cellText = (cell: ExportCell | undefined): string => {
  if (cell === null || cell === undefined) return '';
  return typeof cell === 'string'
    ? cell
    : minorToDecimal(cell.money.minor, cell.money.currency);
};

export const tableRows = (table: ExportTable): string[][] => [
  table.columns.map((c) => c.header),
  ...table.rows.map((r) => table.columns.map((c) => cellText(r[c.key]))),
];
