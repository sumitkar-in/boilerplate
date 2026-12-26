export const TASK_CSV_QUEUE = 'tasks-csv';

export type TaskCsvTenant = {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
  userId: string;
  /** The rights the job was queued with. */
  role: string;
  roleKey: string;
  isSuperAdmin: boolean;
};

export type TaskCsvExportJobData = {
  format?: 'csv' | 'json';
  tenant: TaskCsvTenant;
  projectId?: string;
};

export type TaskCsvImportJobData = {
  tenant: TaskCsvTenant;
  projectId: string;
  csv: string;
};

export type TaskCsvJobData = TaskCsvExportJobData | TaskCsvImportJobData;

export type TaskCsvExportResult = {
  key: string;
  fileName: string;
  rowCount: number;
};

export type TaskCsvImportResult = {
  total: number;
  created: number;
  skipped: number;
  errors: Array<{ line: number; message: string }>;
};
