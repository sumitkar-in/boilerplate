import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { mailConfig } from '../../core/config/mail.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { EmailAdapter } from './adapters/email-adapter';
import { SmtpEmailAdapter } from './adapters/smtp-email.adapter';
import {
  resolvePublicSmtpHost,
  SmtpHostError,
} from './adapters/smtp-host-guard';
import { UpdateSmtpConfigDto } from './dto/smtp-config.dto';
import { ntSmtpConfig } from './entities/smtp-config';

export const SMTP_SECRET_PURPOSE = 'smtp';

/** A tenant's SMTP settings as the API shows them: the password is never included, only whether one is saved. */
export interface SmtpConfigView {
  host: string;
  port: number;
  secure: boolean;
  username: string | null;
  hasPassword: boolean;
  fromEmail: string;
  fromName: string | null;
  enabled: boolean;
}

@Injectable()
export class SmtpConfigService {
  private readonly cipher: SecretCipher;

  constructor(
    private readonly tenantDb: TenantDbService,
    @Inject(mailConfig.KEY)
    private readonly mail: ConfigType<typeof mailConfig>,
  ) {
    this.cipher = new SecretCipher(SMTP_SECRET_PURPOSE, mail.smtpSecretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      ...mfaKeyMaterial(),
    ]);
  }

  async get(tenant: TenantContext): Promise<SmtpConfigView | null> {
    const row = await this.row(tenant);
    return row ? this.view(row) : null;
  }

  async save(
    tenant: TenantContext,
    dto: UpdateSmtpConfigDto,
  ): Promise<SmtpConfigView> {
    if (dto.password && !this.cipher.configured)
      throw new BadRequestException(
        'Saving an SMTP password needs SMTP_SECRET_KEYS to be set on the server',
      );
    await this.assertReachable(dto.host);
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [current] = await db.select().from(ntSmtpConfig).limit(1);
      let passwordEnc = current?.passwordEnc ?? null;
      if (dto.password !== undefined)
        passwordEnc = dto.password
          ? this.cipher.seal(tenant.tenantId, dto.password)
          : null;
      const values = {
        host: dto.host.toLowerCase(),
        port: dto.port,
        secure: dto.secure,
        username: dto.username?.trim() || null,
        passwordEnc,
        fromEmail: dto.fromEmail,
        fromName: dto.fromName?.trim() || null,
        enabled: dto.enabled,
        updatedAt: new Date(),
      };
      const [saved] = current
        ? await db
            .update(ntSmtpConfig)
            .set(values)
            .where(eq(ntSmtpConfig.id, current.id))
            .returning()
        : await db.insert(ntSmtpConfig).values(values).returning();
      return saved;
    });
    return this.view(row);
  }

  async remove(tenant: TenantContext): Promise<void> {
    await this.tenantDb.withTenantDb(tenant, (db) => db.delete(ntSmtpConfig));
  }

  /** The adapter for this tenant's own server, or null when it has none switched on. Used by the worker. */
  async adapterFor(tenant: TenantContext): Promise<EmailAdapter | null> {
    const row = await this.row(tenant);
    if (!row?.enabled) return null;
    return this.build(tenant, row);
  }

  /** An adapter for the saved settings even when they are switched off, so they can be tried before enabling. */
  async testAdapter(tenant: TenantContext): Promise<EmailAdapter> {
    return this.build(
      tenant,
      assertFound(await this.row(tenant), 'SMTP settings'),
    );
  }

  private build(tenant: TenantContext, row: typeof ntSmtpConfig.$inferSelect) {
    return new SmtpEmailAdapter({
      host: row.host,
      port: row.port,
      secure: row.secure,
      username: row.username,
      password: row.passwordEnc
        ? this.cipher.open(tenant.tenantId, row.passwordEnc)
        : null,
      fromEmail: row.fromEmail,
      fromName: row.fromName,
      allowPlain: this.mail.allowPlainSmtp,
      allowPrivateHosts: this.mail.allowPrivateSmtpHosts,
    });
  }

  private async row(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(ntSmtpConfig).limit(1),
    );
    return row;
  }

  private async assertReachable(host: string): Promise<void> {
    try {
      await resolvePublicSmtpHost(host, this.mail.allowPrivateSmtpHosts);
    } catch (e) {
      if (e instanceof SmtpHostError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private view(row: typeof ntSmtpConfig.$inferSelect): SmtpConfigView {
    return {
      host: row.host,
      port: row.port,
      secure: row.secure,
      username: row.username,
      hasPassword: !!row.passwordEnc,
      fromEmail: row.fromEmail,
      fromName: row.fromName,
      enabled: row.enabled,
    };
  }
}

function mfaKeyMaterial(): string[] {
  return (process.env.MFA_KEYS ?? '')
    .split(',')
    .map((e) => e.split(':')[1])
    .filter(Boolean);
}
