import {
  ACCOUNTING_FEATURE_KEY,
  ACCOUNTING_RESOURCES,
} from '@boilerplate/contracts';

/** Module metadata: permissions, audited writes, PII, events. Mutations are audited by the global AuditLogInterceptor. */
export const accountingMeta = {
  key: ACCOUNTING_FEATURE_KEY,
  resources: ACCOUNTING_RESOURCES,
  /** Personal data columns; none until parties arrive (T-177). */
  pii: {} as Record<string, string[]>,
  /** Money columns (bigint minor units + currency); none until vouchers arrive (T-172). */
  money: {} as Record<string, string[]>,
  events: {
    published: [] as string[],
    consumed: ['crm.lead.converted'] as string[],
  },
} as const;
