export const PAYROLL_CSV_QUEUE = 'payroll-csv';

export type CsvJobTenant = {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
};

/** The bank payment file of one approved run. */
export type PaymentFileJobData = {
  tenant: CsvJobTenant;
  runId: string;
  /** Set for the file that pays released holds. */
  batch?: string;
};

export type PaymentFileResult = {
  /** Storage key only: the file is fetched through the authenticated download route. */
  key: string;
  fileName: string;
  rowCount: number;
};
