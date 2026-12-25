import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import {
  ORG_BRANCH_ACCESS_BYPASS,
  RETAIL_FEATURE_KEY,
} from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { PaymentLinksService } from '../payment-links.service';
import { PAYMENT_LINK_QUEUE } from './payment-links.types';

/** Worker-only consumer. */
@Processor(PAYMENT_LINK_QUEUE)
export class PaymentLinksProcessor extends WorkerHost {
  private readonly logger = new Logger(PaymentLinksProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly links: PaymentLinksService,
  ) {
    super();
  }

  async process() {
    let booked = 0;
    for (const t of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(t.id, RETAIL_FEATURE_KEY)))
        continue;
      try {
        booked += await this.links.checkAll({
          tenantId: t.id,
          tenantSlug: t.slug,
          schemaName: t.schemaName,
          userId: '00000000-0000-0000-0000-000000000000',
          permissions: new Set([ORG_BRANCH_ACCESS_BYPASS]),
          enabledFeatures: new Set(['retail']),
        } as unknown as TenantContext);
      } catch (e) {
        this.logger.error(
          `Payment links failed for tenant ${t.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return { booked };
  }
}
