import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { RETAIL_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { SupplierRemindersService } from '../supplier-reminders.service';
import { SUPPLIER_REMINDER_QUEUE } from './supplier-reminders.types';

/** Worker-only consumer. */
@Processor(SUPPLIER_REMINDER_QUEUE)
export class SupplierRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(SupplierRemindersProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly reminders: SupplierRemindersService,
  ) {
    super();
  }

  async process() {
    const today = new Date().toISOString().slice(0, 10);
    let reported = 0;
    for (const t of await this.tenantSweep.getActiveTenants()) {
      // Mail goes through Notifications, so a tenant without it is passed over.
      if (
        !(await this.featureFlags.isEnabled(t.id, RETAIL_FEATURE_KEY)) ||
        !(await this.featureFlags.isEnabled(t.id, 'notifications'))
      )
        continue;
      try {
        reported += await this.reminders.run(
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
          `Supplier reminders failed for tenant ${t.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return { reported };
  }
}
