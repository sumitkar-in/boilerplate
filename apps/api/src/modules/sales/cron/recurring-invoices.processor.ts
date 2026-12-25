import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { SALES_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { RecurringService } from '../recurring.service';
import { SALES_RECURRING_QUEUE } from './recurring.types';

/** Worker-only consumer. */
@Processor(SALES_RECURRING_QUEUE)
export class RecurringInvoicesProcessor extends WorkerHost {
  private readonly logger = new Logger(RecurringInvoicesProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly recurring: RecurringService,
  ) {
    super();
  }

  async process() {
    const today = new Date().toISOString().slice(0, 10);
    let raised = 0;
    const failed: string[] = [];
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(tenant.id, SALES_FEATURE_KEY)))
        continue;
      try {
        raised += await this.recurring.runDue(tenant, today);
      } catch (e) {
        this.logger.error(
          `Recurring invoices failed for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Recurring invoices failed for ${failed.length} tenants`);
    return { raised };
  }
}
