import type { AuditTrailFilter } from '../common/audit-log.service';

export const AUDIT_EXPORT_QUEUE = 'audit-export';

/** Limits of one export, declared once. A request can never raise them. */
export const AUDIT_EXPORT_LIMITS = {
  pageSize: 1000,
  maxRows: 100_000,
  jobRetentionSeconds: 24 * 60 * 60,
  concurrency: 1,
} as const;

export type AuditExportJobData = {
  tenantId: string;
  userId: string;
  filter: Omit<AuditTrailFilter, 'limit' | 'offset'>;
};

export type AuditExportResult = {
  key: string;
  fileName: string;
  rowCount: number;
  /** True when the filter matched more rows than one export carries. */
  truncated: boolean;
};

export const AUDIT_EXPORT_COLUMNS = [
  'seq',
  'time',
  'user',
  'action',
  'entity',
  'entityId',
  'outcome',
  'ip',
  'hash',
] as const;
