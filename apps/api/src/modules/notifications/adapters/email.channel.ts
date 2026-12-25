import { Injectable } from '@nestjs/common';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import type {
  ChannelMessage,
  ChannelSendResult,
  NotificationChannelAdapter,
} from './channel';
import { EmailAdapterFactory } from './email-adapter.factory';

/** Email, through the tenant's own SMTP server or the platform's. */
@Injectable()
export class EmailChannel implements NotificationChannelAdapter {
  readonly channel = 'email';

  constructor(private readonly emailAdapters: EmailAdapterFactory) {}

  async send(
    tenant: TenantContext,
    message: ChannelMessage,
  ): Promise<ChannelSendResult> {
    const adapter = await this.emailAdapters.forTenant(tenant);
    return adapter.send({
      to: message.to,
      subject: message.subject ?? '',
      text: message.body,
      attachments: message.attachments,
    });
  }
}
