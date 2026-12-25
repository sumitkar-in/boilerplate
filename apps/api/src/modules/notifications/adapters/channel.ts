import type { TenantContext } from '../../../core/tenants/tenant-context';

/** Every way a message can reach a person. A channel is usable once an adapter for it is registered. */
export type NotificationChannel = 'email' | 'whatsapp';

export interface ChannelMessage {
  /** An address in the channel's own form: an email address, a phone number. */
  to: string;
  /** Channels without a subject line ignore it. */
  subject?: string;
  body: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}

export interface ChannelSendResult {
  /** The provider's message id, when it gives one. */
  messageId?: string;
  /** Which provider or server carried it. */
  via: string;
}

/**
 * One way of sending a notification. To add a channel, implement this and list the class in
 * `CHANNEL_ADAPTERS` (notifications.module.ts); the queue, the send log and callers stay as they are.
 */
export interface NotificationChannelAdapter {
  readonly channel: NotificationChannel;
  send(
    tenant: TenantContext,
    message: ChannelMessage,
  ): Promise<ChannelSendResult>;
}

export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');
