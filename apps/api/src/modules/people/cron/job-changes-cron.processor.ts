import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { JobChangesService } from '../job-changes.service';
import { JOB_CHANGES_QUEUE } from './job-changes.cron';

/** Worker-only consumer: applies transfers and promotions that have come due. */
@Processor(JOB_CHANGES_QUEUE)
export class JobChangesCronProcessor extends WorkerHost {
  private readonly logger = new Logger(JobChangesCronProcessor.name);

  constructor(
    private readonly sweepService: TenantSweepService,
    private readonly flags: FeatureFlagsService,
    private readonly changes: JobChangesService,
  ) {
    super();
  }

  /** One tenant failing does not stop the others; the job then fails so it is noticed. */
  async process() {
    const failed: string[] = [];
    for (const tenant of await this.sweepService.getActiveTenants()) {
      try {
        if (!(await this.flags.isEnabled(tenant.id, 'people'))) continue;
        const result = await this.changes.applyDue({
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          schemaName: tenant.schemaName,
          enabledFeatures: new Set(['people']),
        } as unknown as TenantContext);
        if (result.failed.length) failed.push(tenant.id);
      } catch (e) {
        this.logger.error(
          `Job changes failed for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Job changes failed for ${failed.length} tenants`);
  }
}
