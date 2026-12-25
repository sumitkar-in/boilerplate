import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { INVENTORY_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { LowStockService } from '../low-stock.service';
import { LOW_STOCK_QUEUE } from './low-stock.types';

/** Worker-only consumer. */
@Processor(LOW_STOCK_QUEUE)
export class LowStockProcessor extends WorkerHost {
  private readonly logger = new Logger(LowStockProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly lowStock: LowStockService,
  ) {
    super();
  }

  async process() {
    let reported = 0;
    for (const t of await this.tenantSweep.getActiveTenants()) {
      // Mail goes through Notifications, so a tenant without it is passed over.
      if (
        !(await this.featureFlags.isEnabled(t.id, INVENTORY_FEATURE_KEY)) ||
        !(await this.featureFlags.isEnabled(t.id, 'notifications'))
      )
        continue;
      try {
        reported += await this.lowStock.run({
          tenantId: t.id,
          tenantSlug: t.slug,
          schemaName: t.schemaName,
          userId: '00000000-0000-0000-0000-000000000000',
          permissions: new Set<string>(),
          enabledFeatures: new Set(['inventory', 'notifications']),
        } as unknown as TenantContext);
      } catch (e) {
        this.logger.error(
          `Low stock check failed for tenant ${t.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return { reported };
  }
}
