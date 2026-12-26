import { toCsv } from '../../../core/common/csv';
import { ACCOUNTING_CSV_LIMITS } from '../jobs/accounting-csv.types';
import { xlsxRows } from './xlsx';

/** A statement workbook as the CSV the importer already checks. */
export async function statementCsv(base64: string): Promise<string> {
  const rows = await xlsxRows(Buffer.from(base64, 'base64'), {
    maxRows: ACCOUNTING_CSV_LIMITS.maxImportRows,
    maxColumns: ACCOUNTING_CSV_LIMITS.maxImportColumns,
    maxUnpackedBytes: ACCOUNTING_CSV_LIMITS.maxXlsxUnpackedBytes,
  });
  return toCsv(rows);
}
