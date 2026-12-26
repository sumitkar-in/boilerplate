import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { DigestService } from '../digest.service';
import { DIGEST_QUEUE } from '../jobs/digest.types';

@Processor(DIGEST_QUEUE)
export class DigestCronProcessor extends WorkerHost {
  private readonly logger = new Logger(DigestCronProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly features: FeatureFlagsService,
    private readonly digests: DigestService,
  ) {
    super();
  }

  async process(): Promise<{ sent: number }> {
    let sent = 0;
    const failed: string[] = [];
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.features.isEnabled(tenant.id, 'notifications')))
        continue;
      try {
        sent += await this.digests.run({
          tenantId: tenant.id,
          schemaName: tenant.schemaName,
        } as TenantContext);
      } catch (err) {
        this.logger.error(
          `Digests failed for tenant ${tenant.id}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Digests failed for ${failed.length} tenants`);
    return { sent };
  }
}
