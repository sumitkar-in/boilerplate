import type { HrEmploymentStatus, HrWorkTime } from '@boilerplate/contracts';

export const PEOPLE_CSV_QUEUE = 'people-csv';

export type CsvJobTenant = {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
};

export type PeopleCsvExportJobData = {
  tenant: CsvJobTenant;
  status?: 'active' | HrEmploymentStatus;
  type?: string;
  workTime?: HrWorkTime;
  branch?: string;
  company?: string;
  seeSuspensions?: boolean;
  branches?: string[] | null;
  requestedBy?: string;
};
export type PeopleCsvImportJobData = { tenant: CsvJobTenant; csv: string };
export type PeopleCsvJobData = PeopleCsvExportJobData | PeopleCsvImportJobData;

export type PeopleCsvExportResult = {
  /** Storage key only: the file is fetched through the authenticated download route. */
  key: string;
  fileName: string;
  rowCount: number;
};
export type PeopleCsvImportResult = {
  rowsRead: number;
  created: number;
  skipped: number;
  errors: Array<{ line: number; message: string }>;
};
