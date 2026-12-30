import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { TenantClock } from '../../../core/tenants/tenant-clock';
import { RecurringService } from '../recurring.service';
import { RECURRING_ENTRIES_QUEUE } from './recurring-entries.types';

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
@Processor(RECURRING_ENTRIES_QUEUE)
export class RecurringEntriesCronProcessor extends WorkerHost {
  private readonly logger = new Logger(RecurringEntriesCronProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly recurring: RecurringService,
    private readonly clock: TenantClock,
  ) {
    super();
  }

  /** One tenant failing does not stop the others; the job then fails so it is noticed. */
  async process(): Promise<{ made: number }> {
    let made = 0;
    let failed = 0;
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(tenant.id, 'accounting')))
        continue;
      const context = {
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        schemaName: tenant.schemaName,
        // People decides which department chain an automatic entry follows.
        enabledFeatures: new Set(
          (await this.featureFlags.isEnabled(tenant.id, 'people'))
            ? ['accounting', 'people']
            : ['accounting'],
        ),
        permissions: new Set<string>(),
      } as unknown as TenantContext;
      try {
        made += await this.recurring.sweep(
          context,
          await this.clock.today(context),
        );
      } catch (e) {
        this.logger.error(
          `Could not repeat entries for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed += 1;
      }
    }
    this.logger.log(`Recurring entries made: ${made}`);
    if (failed)
      throw new Error(`Could not repeat entries for ${failed} tenants`);
    return { made };
  }
}
