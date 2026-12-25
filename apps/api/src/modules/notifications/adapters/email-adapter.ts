/** What the notification code needs from any way of sending email. Providers implement this; callers never see them. */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}

export interface EmailSendResult {
  /** The provider's message id, when it gives one. */
  messageId?: string;
  /** Where the message went: the tenant's own server or the platform's. */
  via: 'tenant-smtp' | 'platform';
}

export interface EmailAdapter {
  send(message: EmailMessage): Promise<EmailSendResult>;
}
