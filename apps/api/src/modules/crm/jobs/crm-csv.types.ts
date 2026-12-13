export const CRM_CSV_QUEUE = 'crm-csv';

export const CRM_CSV_EXPORT_RESOURCES = [
  'accounts',
  'contacts',
  'leads',
  'deals',
] as const;
export const CRM_CSV_IMPORT_RESOURCES = [
  'accounts',
  'contacts',
  'leads',
] as const;
export type CrmCsvExportResource = (typeof CRM_CSV_EXPORT_RESOURCES)[number];
export type CrmCsvImportResource = (typeof CRM_CSV_IMPORT_RESOURCES)[number];

/** JSON-serialisable slice of TenantContext that a queued job carries. */
export type CrmCsvTenant = {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
  userId: string;
};

export type CrmCsvExportJobData = {
  tenant: CrmCsvTenant;
  resource: CrmCsvExportResource;
  query: object;
};
export type CrmCsvImportJobData = {
  tenant: CrmCsvTenant;
  resource: CrmCsvImportResource;
  csv: string;
};
export type CrmCsvJobData = CrmCsvExportJobData | CrmCsvImportJobData;

export type CrmCsvExportResult = {
  key: string;
  fileName: string;
  rowCount: number;
};
export type CrmCsvImportResult = {
  rowsRead: number;
  created: number;
  skipped: number;
  errors: Array<{ line: number; message: string }>;
};

/** CSV column <-> field. Headers are the field keys, matched case-insensitively. */
export const CRM_CSV_COLUMNS: Record<CrmCsvExportResource, readonly string[]> =
  {
    accounts: ['name', 'industry', 'website', 'phone', 'email', 'notes'],
    contacts: ['name', 'email', 'phone', 'title', 'accountId'],
    leads: ['name', 'email', 'phone', 'company', 'source', 'status', 'ownerId'],
    deals: [
      'title',
      'accountId',
      'contactId',
      'pipelineId',
      'stageId',
      'amountMinor',
      'currency',
      'expectedClose',
      'status',
      'ownerId',
    ],
  };
