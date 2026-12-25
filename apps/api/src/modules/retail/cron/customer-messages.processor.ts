import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { RETAIL_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { CustomerMessagesService } from '../customer-messages.service';
import { CUSTOMER_MESSAGE_QUEUE } from './customer-messages.types';

/** Worker-only consumer. */
@Processor(CUSTOMER_MESSAGE_QUEUE)
export class CustomerMessagesProcessor extends WorkerHost {
  private readonly logger = new Logger(CustomerMessagesProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly messages: CustomerMessagesService,
  ) {
    super();
  }

  async process() {
    const today = new Date().toISOString().slice(0, 10);
    let sent = 0;
    for (const t of await this.tenantSweep.getActiveTenants()) {
      // Mail goes through Notifications, so a tenant without it is passed over.
      if (
        !(await this.featureFlags.isEnabled(t.id, RETAIL_FEATURE_KEY)) ||
        !(await this.featureFlags.isEnabled(t.id, 'notifications'))
      )
        continue;
      try {
        sent += await this.messages.run(
          {
            tenantId: t.id,
            tenantSlug: t.slug,
            schemaName: t.schemaName,
            userId: '00000000-0000-0000-0000-000000000000',
            permissions: new Set<string>(),
            enabledFeatures: new Set(['retail', 'notifications']),
          } as unknown as TenantContext,
          today,
        );
      } catch (e) {
        this.logger.error(
          `Customer messages failed for tenant ${t.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return { sent };
  }
}
