import { registerAs } from '@nestjs/config';

const DEFAULT_SMTP_PORT = 587;

/** The platform's own outgoing mail, used for tenants that have not set up their own SMTP. Empty host = dev capture only. */
export const mailConfig = registerAs('mail', () => ({
  host: process.env.MAIL_HOST ?? '',
  port: Number(process.env.MAIL_PORT ?? DEFAULT_SMTP_PORT),
  secure: process.env.MAIL_SECURE === 'true',
  user: process.env.MAIL_USER ?? '',
  password: process.env.MAIL_PASSWORD ?? '',
  from: process.env.MAIL_FROM ?? 'no-reply@example.com',
  /** Keys that seal tenant SMTP passwords: `id:64-hex`, comma separated, first key writes. */
  smtpSecretKeys:
    process.env.SMTP_SECRET_KEYS ??
    (process.env.NODE_ENV === 'test' ? `test:${'ab'.repeat(32)}` : ''),
  /** Allow tenant SMTP without TLS (development only). */
  allowPlainSmtp: process.env.SMTP_ALLOW_PLAIN === 'true',
  /** Allow tenant SMTP hosts on private networks (development only). */
  allowPrivateSmtpHosts: process.env.SMTP_ALLOW_PRIVATE_HOSTS === 'true',
}));

export type MailConfig = ReturnType<typeof mailConfig>;
