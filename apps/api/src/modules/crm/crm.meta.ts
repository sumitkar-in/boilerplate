import {
  CRM_FEATURE_KEY,
  CRM_LEAD_CONVERTED_EVENT,
  CRM_RESOURCES,
} from '@boilerplate/contracts';

/** Module metadata: permissions, audited writes, PII, events. Mutations are audited by the global AuditLogInterceptor. */
export const crmMeta = {
  key: CRM_FEATURE_KEY,
  resources: CRM_RESOURCES,
  /** Columns holding personal data; never log or put in event payloads. */
  pii: {
    crm_accounts: ['email', 'phone'],
    crm_contacts: ['name', 'email', 'phone'],
    crm_leads: ['name', 'email', 'phone'],
  },
  /** Money columns (bigint minor units + currency). */
  money: { crm_deals: ['amount_minor'] },
  events: { published: [CRM_LEAD_CONVERTED_EVENT], consumed: [] as string[] },
} as const;
