import type { NotificationChannel } from '../adapters/channel';
import type { TenantContext } from '../../../core/tenants/tenant-context';

export const NOTIFICATIONS_QUEUE = 'notifications-queue';

export interface BaseNotificationJob {
  tenant: TenantContext;
  logId: string;
}

export interface SendMessageJobData extends BaseNotificationJob {
  /** The channel that carries it. */
  type: NotificationChannel;
  recipient: string;
  subject?: string;
  body: string;
  /** Base64: the API and the worker may not share a file store, and the job is dropped once done. */
  attachments?: Array<{ filename: string; contentBase64: string }>;
}

export interface SendWebhookJobData extends BaseNotificationJob {
  type: 'webhook';
  recipient: string;
  payload: any;
}

export type NotificationJobPayload = SendMessageJobData | SendWebhookJobData;
