import * as nodemailer from 'nodemailer';
import type {
  EmailAdapter,
  EmailMessage,
  EmailSendResult,
} from './email-adapter';
import { resolvePublicSmtpHost } from './smtp-host-guard';

const CONNECT_TIMEOUT_MS = 10_000;
const IO_TIMEOUT_MS = 20_000;

export interface SmtpSettings {
  host: string;
  port: number;
  /** Implicit TLS (port 465 style). When false, STARTTLS is required unless plain is allowed. */
  secure: boolean;
  username?: string | null;
  password?: string | null;
  fromEmail: string;
  fromName?: string | null;
  allowPlain: boolean;
  allowPrivateHosts: boolean;
}

/** Sends through one tenant's own SMTP server. */
export class SmtpEmailAdapter implements EmailAdapter {
  constructor(private readonly settings: SmtpSettings) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const s = this.settings;
    // Connect to the checked address, and keep the real name for the certificate check.
    const address = await resolvePublicSmtpHost(s.host, s.allowPrivateHosts);
    const transport = nodemailer.createTransport({
      host: address,
      port: s.port,
      secure: s.secure,
      requireTLS: !s.secure && !s.allowPlain,
      auth: s.username
        ? { user: s.username, pass: s.password ?? '' }
        : undefined,
      tls: { servername: s.host, rejectUnauthorized: true },
      connectionTimeout: CONNECT_TIMEOUT_MS,
      greetingTimeout: CONNECT_TIMEOUT_MS,
      socketTimeout: IO_TIMEOUT_MS,
    });
    try {
      const info = (await transport.sendMail({
        from: s.fromName
          ? { name: s.fromName, address: s.fromEmail }
          : s.fromEmail,
        to: message.to,
        subject: message.subject,
        text: message.text,
        attachments: message.attachments,
      })) as { messageId?: string };
      return { messageId: info.messageId, via: 'tenant-smtp' };
    } finally {
      transport.close();
    }
  }
}
