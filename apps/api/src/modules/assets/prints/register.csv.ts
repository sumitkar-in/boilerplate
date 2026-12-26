import { toCsv } from '../../../core/common/csv';

type Row = {
  assetNo: string;
  name: string;
  status: string;
  purchaseDate: string;
  currency: string;
  costMinor: string;
  depreciatedMinor: string;
  bookValueMinor: string;
};

const COLUMNS = [
  'assetNo',
  'name',
  'status',
  'purchaseDate',
  'currency',
  'costMinor',
  'depreciatedMinor',
  'bookValueMinor',
] as const;

/** The register as a file; amounts are in minor units, as the column names say. */
export const registerCsv = (rows: Row[]) =>
  toCsv([
    [...COLUMNS],
    ...rows.map((r) => COLUMNS.map((c) => String(r[c] ?? ''))),
  ]);
