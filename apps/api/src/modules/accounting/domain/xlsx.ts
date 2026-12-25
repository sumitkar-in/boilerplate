import { inflateRawSync } from 'node:zlib';
import { Workbook, type Cell } from 'exceljs';
import { cellText, type ExportTable } from './export-table';

export class XlsxError extends Error {}

/** A spreadsheet number is a float: beyond this many significant digits an amount is kept as text. */
const EXACT_DIGITS = 15;

export async function toXlsx(table: ExportTable): Promise<Buffer> {
  const book = new Workbook();
  // Sheet names may not hold these characters and stop at 31.
  const sheet = book.addWorksheet(
    table.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31),
  );
  sheet.addRow(table.columns.map((c) => c.header)).font = { bold: true };
  for (const row of table.rows) {
    const written = sheet.addRow([]);
    table.columns.forEach((column, i) => {
      const value = row[column.key];
      if (value === null || value === undefined) return;
      const cell = written.getCell(i + 1);
      const text = cellText(value);
      // A string is stored as a string, never as a formula, so text needs no escaping here.
      if (typeof value === 'string') cell.value = text;
      else if (text.replace(/\D/g, '').replace(/^0+/, '').length > EXACT_DIGITS)
        cell.value = text;
      else {
        const places = text.split('.')[1]?.length ?? 0;
        cell.value = Number(text);
        cell.numFmt = places ? `#,##0.${'0'.repeat(places)}` : '#,##0';
      }
    });
  }
  table.columns.forEach((c, i) => {
    sheet.getColumn(i + 1).width = c.money ? 18 : 24;
  });
  return Buffer.from(await book.xlsx.writeBuffer());
}

/**
 * Refuses a file that unpacks to more than `maxBytes`, by really inflating each entry: the sizes a zip
 * declares cannot be trusted.
 */
export function assertUnpackedSize(file: Buffer, maxBytes: number): void {
  const bad = () => new XlsxError('Not a readable .xlsx file');
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > file.length) throw bad();
  let at = file.readUInt32LE(end + 16);
  let left = maxBytes;
  for (let n = file.readUInt16LE(end + 10); n > 0; n -= 1) {
    if (at + 46 > file.length || file.readUInt32LE(at) !== 0x02014b50)
      throw bad();
    const method = file.readUInt16LE(at + 10);
    const size = file.readUInt32LE(at + 20);
    const local = file.readUInt32LE(at + 42);
    if (local + 30 > file.length) throw bad();
    const start =
      local +
      30 +
      file.readUInt16LE(local + 26) +
      file.readUInt16LE(local + 28);
    const data = file.subarray(start, start + size);
    let unpacked = data.length;
    if (method === 8) {
      try {
        unpacked = inflateRawSync(data, {
          maxOutputLength: Math.max(1, left),
        }).length;
      } catch {
        throw new XlsxError('The file is too large once unpacked, or damaged');
      }
    } else if (method !== 0) throw bad();
    left -= unpacked;
    if (left < 0) throw new XlsxError('The file is too large once unpacked');
    at +=
      46 +
      file.readUInt16LE(at + 28) +
      file.readUInt16LE(at + 30) +
      file.readUInt16LE(at + 32);
  }
}

/** A cell as the text a person sees, so that a code such as 001 keeps its zeros. */
function readCell(cell: Cell): string {
  let value: unknown = cell.value;
  if (value && typeof value === 'object' && 'result' in value)
    value = value.result;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number') {
    const zeros = /^0+$/.test(cell.numFmt ?? '') ? cell.numFmt.length : 0;
    return String(value).padStart(zeros, '0');
  }
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'string') return value;
  return value ? cell.text : '';
}

/** The first sheet as rows of text, blank rows dropped. */
export async function xlsxRows(
  file: Buffer,
  limits: { maxRows: number; maxColumns: number; maxUnpackedBytes: number },
): Promise<string[][]> {
  assertUnpackedSize(file, limits.maxUnpackedBytes);
  const book = new Workbook();
  try {
    await book.xlsx.load(file as unknown as ArrayBuffer);
  } catch {
    throw new XlsxError('Not a readable .xlsx file');
  }
  const sheet = book.worksheets[0];
  if (!sheet) throw new XlsxError('The workbook has no sheet');
  // The header row is not counted against the limit.
  if (sheet.actualRowCount > limits.maxRows + 1)
    throw new XlsxError(`The sheet has more than ${limits.maxRows} rows`);
  const rows: string[][] = [];
  sheet.eachRow((row) => {
    // One cell far to the right would otherwise make every column before it.
    if (row.cellCount > limits.maxColumns)
      throw new XlsxError(
        `The sheet has more than ${limits.maxColumns} columns`,
      );
    const cells: string[] = [];
    for (let i = 1; i <= row.cellCount; i += 1)
      cells.push(readCell(row.getCell(i)));
    if (cells.some((c) => c.trim() !== '')) rows.push(cells);
  });
  return rows;
}
