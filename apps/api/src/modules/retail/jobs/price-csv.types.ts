import type { TenantContext } from '../../../core/tenants/tenant-context';

export const PRICE_CSV_QUEUE = 'retail-price-csv';
export const PRICE_CSV_COLUMNS = [
  'sku',
  'customerCode',
  'groupId',
  'branchId',
  'priceMinor',
  'validFrom',
] as const;
export const PRICE_CSV_LIMITS = {
  maxImportRows: 10_000,
  maxReportedErrors: 50,
  maxCsvChars: 1024 * 1024,
  exportPageSize: 1000,
  jobRetentionSeconds: 24 * 60 * 60,
} as const;

/** What the worker needs to act as the person who asked. Permissions are checked before queueing. */
export type PriceCsvActor = Pick<
  TenantContext,
  'tenantId' | 'tenantSlug' | 'schemaName' | 'userId' | 'role' | 'roleKey'
> & { permissions: string[] };

export type PriceCsvJob =
  | { kind: 'export'; actor: PriceCsvActor }
  | { kind: 'import'; actor: PriceCsvActor; csv: string };

export type PriceCsvResult =
  | { csv: string; rows: number }
  | { imported: number; errors: Array<{ row: number; message: string }> };
