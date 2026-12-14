import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { mailConfig } from '../../../core/config/mail.config';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { SmtpConfigService } from '../smtp-config.service';
import type { EmailAdapter } from './email-adapter';
import { PlatformEmailAdapter } from './platform-email.adapter';

/** Chooses how a tenant's email goes out: its own SMTP server when it has switched one on, the platform's otherwise. */
@Injectable()
export class EmailAdapterFactory {
  private readonly platform: EmailAdapter;

  constructor(
    private readonly smtp: SmtpConfigService,
    @Inject(mailConfig.KEY) mail: ConfigType<typeof mailConfig>,
  ) {
    this.platform = new PlatformEmailAdapter(mail);
  }

  async forTenant(tenant: TenantContext): Promise<EmailAdapter> {
    return (await this.smtp.adapterFor(tenant)) ?? this.platform;
  }
}
