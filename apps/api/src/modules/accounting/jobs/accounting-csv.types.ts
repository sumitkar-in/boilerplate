import { gstReportColumns } from '../domain/gst-returns';
export const ACCOUNTING_CSV_QUEUE = 'accounting-csv';

/** Reports, exported through the same job (export only). */
export const ACCOUNTING_REPORT_RESOURCES = [
  'day-book',
  'ledger',
  'trial-balance',
  'profit-loss',
  'profit-loss-sections',
  'balance-sheet',
  'balance-sheet-schedule',
  'cash-flow-statement',
  'cash-flow',
  'ageing',
  'bills',
  // Setup lists and drafts
  'voucher-types',
  'tax-codes',
  'bank-accounts',
  'voucher-drafts',
  'voucher-list',
  'register-sales',
  'register-purchase',
  'receivables',
  'payables',
  'receivable-bills',
  'payable-bills',
  'statement-lines',
] as const;
export type AccountingReportResource =
  (typeof ACCOUNTING_REPORT_RESOURCES)[number];

export const ACCOUNTING_EXPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export type AccountingExportFormat = (typeof ACCOUNTING_EXPORT_FORMATS)[number];
export const ACCOUNTING_EXPORT_TYPES: Record<AccountingExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

export const ACCOUNTING_CSV_RESOURCES = [
  'ledgers',
  'parties',
  'cost-centres',
  'hsn-codes',
  'uqc',
  'gst-sales-register',
  'gst-purchase-register',
  'gst-gstr1',
  'gst-gstr3b',
  // Not CSV: an XML file for TallyPrime, built by the same export job.
  'tally',
] as const;
export type AccountingCsvResource = (typeof ACCOUNTING_CSV_RESOURCES)[number];
export type AccountingExportResource =
  AccountingCsvResource | AccountingReportResource;

/** Voucher lines come in as drafts, grouped by reference; drafts are exported by the report path. */
export const DRAFT_IMPORT_RESOURCE = 'voucher-drafts';
export type AccountingImportResource =
  AccountingCsvResource | typeof DRAFT_IMPORT_RESOURCE;
export const DRAFT_IMPORT_COLUMNS = [
  'reference',
  'date',
  'type',
  'narration',
  'ledger',
  'debit',
  'credit',
  'lineNarration',
] as const;

/** GST reports can be exported only; their columns come from the report itself. */
export const ACCOUNTING_CSV_IMPORTABLE = [
  'ledgers',
  'parties',
  'cost-centres',
  'hsn-codes',
  'uqc',
  DRAFT_IMPORT_RESOURCE,
] as const;

/** Limits of one CSV job, declared once. A request body can never raise them. */
export const ACCOUNTING_CSV_LIMITS = {
  exportPageSize: 1000,
  maxImportRows: 50_000,
  maxImportColumns: 100,
  maxTallyVouchers: 20_000,
  maxReportedErrors: 50,
  maxCsvChars: 20 * 1024 * 1024,
  jobRetentionSeconds: 24 * 60 * 60,
  concurrency: 2,
  reportPageSize: 200,
  maxReportRows: 100_000,
  maxXlsxUnpackedBytes: 100 * 1024 * 1024,
} as const;

/** CSV column <-> field. Headers are the field keys, matched case-insensitively. Opening balances are not imported. */
export const ACCOUNTING_CSV_COLUMNS: Record<
  AccountingCsvResource,
  { export: readonly string[]; import: readonly string[] }
> = {
  // A group is named, not coded, and must exist. Balances are not imported.
  ledgers: {
    export: ['code', 'name', 'group', 'isContra', 'isActive', 'description'],
    import: ['code', 'name', 'group', 'isContra', 'isActive', 'description'],
  },
  parties: {
    export: ['code', 'name', 'kind', 'email', 'phone', 'taxId', 'isActive'],
    import: ['code', 'name', 'kind', 'email', 'phone', 'taxId'],
  },
  // A parent is named by its code and must already exist, so list parents first.
  'cost-centres': {
    export: ['code', 'name', 'parentCode', 'isActive'],
    import: ['code', 'name', 'parentCode', 'isActive'],
  },
  // kind is hsn or sac; taxCode names an existing tax code by its code.
  'hsn-codes': {
    export: ['kind', 'code', 'description', 'taxCode', 'isActive'],
    import: ['kind', 'code', 'description', 'taxCode', 'isActive'],
  },
  uqc: {
    export: ['code', 'name', 'isActive'],
    import: ['code', 'name', 'isActive'],
  },
  'gst-sales-register': {
    export: gstReportColumns('sales-register'),
    import: [],
  },
  'gst-purchase-register': {
    export: gstReportColumns('purchase-register'),
    import: [],
  },
  'gst-gstr1': { export: gstReportColumns('gstr1'), import: [] },
  'gst-gstr3b': { export: gstReportColumns('gstr3b'), import: [] },
  tally: { export: [], import: [] },
};

/** The permission resource a CSV resource is checked against; the tax masters follow the tax codes. */
export const ACCOUNTING_CSV_PERMISSION: Record<
  AccountingExportResource,
  string
> = {
  ledgers: 'ledgers',
  parties: 'parties',
  'cost-centres': 'cost-centres',
  'hsn-codes': 'tax-codes',
  uqc: 'tax-codes',
  'gst-sales-register': 'tax-lines',
  'gst-purchase-register': 'tax-lines',
  'gst-gstr1': 'tax-lines',
  'gst-gstr3b': 'tax-lines',
  'day-book': 'reports',
  ledger: 'reports',
  'trial-balance': 'reports',
  'profit-loss': 'reports',
  'profit-loss-sections': 'reports',
  'balance-sheet': 'reports',
  'balance-sheet-schedule': 'reports',
  'cash-flow-statement': 'reports',
  'cash-flow': 'reports',
  ageing: 'reports',
  bills: 'bills',
  'voucher-types': 'voucher-types',
  'tax-codes': 'tax-codes',
  'bank-accounts': 'bank-accounts',
  'voucher-drafts': 'voucher-drafts',
  'voucher-list': 'vouchers',
  'register-sales': 'reports',
  'register-purchase': 'reports',
  receivables: 'reports',
  payables: 'reports',
  'receivable-bills': 'reports',
  'payable-bills': 'reports',
  'statement-lines': 'reconciliations',
  tally: 'vouchers',
};

/** JSON-serialisable slice of TenantContext that a queued job carries. */
export type AccountingCsvTenant = {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
  userId: string;
  allBranches?: boolean;
};

export type AccountingCsvExportJobData = {
  tenant: AccountingCsvTenant;
  resource: AccountingExportResource;
  query: object;
  /** Absent on jobs queued before formats existed: CSV. */
  format?: AccountingExportFormat;
};
export type AccountingCsvImportJobData = {
  tenant: AccountingCsvTenant;
  resource: AccountingImportResource;
  /** One of the two: CSV text, or an .xlsx file in base64. */
  csv?: string;
  xlsx?: string;
};
/** A bank statement import; `resource` is there for the job status response. */
export type BankStatementJobData = {
  tenant: AccountingCsvTenant;
  resource: 'bank-statements';
  bankAccountId: string;
  openingBalanceMinor: string;
  closingBalanceMinor: string;
  csv: string;
  /** Base64 workbook, turned into CSV by the worker. */
  xlsx?: string;
};
export type Gstr2bJobData = {
  tenant: AccountingCsvTenant;
  resource: 'gstr-2b';
  period: string;
  gstin: string;
  csv?: string;
  xlsx?: string;
};
export type AccountingCsvJobData =
  | Gstr2bJobData
  | AccountingCsvExportJobData
  | AccountingCsvImportJobData
  | BankStatementJobData;

export type AccountingCsvExportResult = {
  key: string;
  fileName: string;
  rowCount: number;
};
/** `existing` rows already had that code and were left alone, which makes re-running the same file safe. */
export type AccountingCsvImportResult = {
  rowsRead: number;
  created: number;
  existing: number;
  skipped: number;
  errors: Array<{ line: number; message: string }>;
};
