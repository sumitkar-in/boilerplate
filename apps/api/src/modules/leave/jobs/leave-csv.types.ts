export const LEAVE_CSV_QUEUE = 'leave-csv';

export type LeaveCsvJobData = {
  tenant: { tenantId: string; tenantSlug: string; schemaName: string };
  year: number;
};
export type LeaveCsvResult = {
  /** Storage key only: the file is fetched through the authenticated download route. */
  key: string;
  fileName: string;
  rowCount: number;
};
