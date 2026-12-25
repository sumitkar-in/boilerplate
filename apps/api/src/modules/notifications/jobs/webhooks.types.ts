export const WEBHOOK_QUEUE = 'webhook-deliveries';

export type WebhookTenant = { tenantId: string; schemaName: string };

export interface WebhookJob {
  tenant: WebhookTenant;
  deliveryId: string;
}
