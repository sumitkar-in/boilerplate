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
  batch: string;
};

/** All the payslips of one approved run, as one PDF. */
export type PayslipsJobData = {
  tenant: CsvJobTenant;
  runId: string;
  locale: string;
  /** Which file of how many, from 1. */
  part: number;
  size: number;
};

/** The provident fund return of one month. */
export type EcrJobData = {
  tenant: CsvJobTenant;
  month: string;
  company?: string;
};

/** The salary register of one run. */
export type RegisterJobData = { tenant: CsvJobTenant; runId: string };

export type PaymentFileResult = {
  /** Storage key only: the file is fetched through the authenticated download route. */
  key: string;
  fileName: string;
  rowCount: number;
};

export const NOTICE_JOB = 'payslip-notices';
export const NOTICE_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: true,
};
/** Telling the people paid by one run. */
export type NoticeJobData = {
  tenant: CsvJobTenant;
  runId: string;
  month: string;
};

/** One quarter's salary tax figures. */
export type TdsJobData = {
  tenant: CsvJobTenant;
  year: number;
  quarter: number;
  company?: string;
};
