export const CRM_FEATURE_KEY = 'crm';

export const CRM_RESOURCES = [
  'accounts',
  'contacts',
  'leads',
  'deals',
  'pipelines',
  'activities',
  'notes',
] as const;
export type CrmResource = (typeof CRM_RESOURCES)[number];

export const CRM_ACTIONS = ['read', 'create', 'update', 'delete'] as const;
export type CrmAction = (typeof CRM_ACTIONS)[number];

/** `crm:<resource>:<action>` */
export const crmPermission = (resource: CrmResource, action: CrmAction) =>
  `crm:${resource}:${action}` as const;

/** Special action: convert a lead into account + contact (+ deal). */
export const CRM_CONVERT_LEAD_PERMISSION = 'crm:leads:convert';

const all = (actions: readonly CrmAction[], resources: readonly CrmResource[]) =>
  resources.flatMap((r) => actions.map((a) => crmPermission(r, a)));

/** Permissions per tenant role; spread into DEFAULT_ROLE_PERMISSIONS. */
export const CRM_ROLE_PERMISSIONS = {
  admin: ['crm:*'],
  member: [
    ...all(CRM_ACTIONS, CRM_RESOURCES.filter((r) => r !== 'pipelines')),
    crmPermission('pipelines', 'read'),
    CRM_CONVERT_LEAD_PERMISSION,
  ],
  viewer: all(['read'], CRM_RESOURCES),
} as const;

export const CRM_LEAD_STATUSES = ['new', 'contacted', 'qualified', 'converted', 'lost'] as const;
export type CrmLeadStatus = (typeof CRM_LEAD_STATUSES)[number];

/** Statuses a user may set directly; `converted` is reached only through the convert endpoint. */
export const CRM_LEAD_STATUS_INPUT = ['new', 'contacted', 'qualified', 'lost'] as const;

export const CRM_DEAL_STATUSES = ['open', 'won', 'lost'] as const;
export type CrmDealStatus = (typeof CRM_DEAL_STATUSES)[number];

export const CRM_ACTIVITY_TYPES = ['call', 'meeting', 'email', 'task'] as const;
export type CrmActivityType = (typeof CRM_ACTIVITY_TYPES)[number];

/** Entities an activity or note can attach to. */
export const CRM_ENTITY_TYPES = ['account', 'contact', 'lead', 'deal'] as const;
export type CrmEntityType = (typeof CRM_ENTITY_TYPES)[number];

/** Domain event published when a lead becomes a customer (consumed by accounting). */
export const CRM_LEAD_CONVERTED_EVENT = 'crm.lead.converted';
export interface CrmLeadConvertedPayload {
  leadId: string;
  accountId: string;
  contactId: string | null;
  dealId: string | null;
}
