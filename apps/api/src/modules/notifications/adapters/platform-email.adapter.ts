import * as nodemailer from 'nodemailer';
import type { MailConfig } from '../../../core/config/mail.config';
import type {
  EmailAdapter,
  EmailMessage,
  EmailSendResult,
} from './email-adapter';

/** The platform's own mail. With no MAIL_HOST set it only captures the message in memory, for development. */
export class PlatformEmailAdapter implements EmailAdapter {
  private readonly transport: nodemailer.Transporter;

  constructor(private readonly config: MailConfig) {
    this.transport = config.host
      ? nodemailer.createTransport({
          host: config.host,
          port: config.port,
          secure: config.secure,
          auth: config.user
            ? { user: config.user, pass: config.password }
            : undefined,
        })
      : nodemailer.createTransport({ streamTransport: true, buffer: true });
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const info = (await this.transport.sendMail({
      from: this.config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      attachments: message.attachments,
    })) as { messageId?: string };
    return { messageId: info.messageId, via: 'platform' };
  }
}
