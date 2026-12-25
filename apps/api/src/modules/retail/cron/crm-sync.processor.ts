import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { RETAIL_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { CrmSyncService } from '../crm-sync.service';
import { CRM_SYNC_QUEUE } from './crm-sync.types';

/** Worker-only consumer: one company when asked from the screen, every company on the schedule. */
@Processor(CRM_SYNC_QUEUE)
export class CrmSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(CrmSyncProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly sync: CrmSyncService,
  ) {
    super();
  }

  async process(job: Job<{ tenant?: TenantContext }>) {
    let sent = 0;
    for (const t of await this.tenantSweep.getActiveTenants()) {
      if (job.data?.tenant && job.data.tenant.tenantId !== t.id) continue;
      if (!(await this.featureFlags.isEnabled(t.id, RETAIL_FEATURE_KEY)))
        continue;
      try {
        sent += await this.sync.run({
          tenantId: t.id,
          tenantSlug: t.slug,
          schemaName: t.schemaName,
        } as TenantContext);
      } catch (e) {
        this.logger.error(
          `CRM sync failed for tenant ${t.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return { sent };
  }
}
