import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { TenantClock } from '../../../core/tenants/tenant-clock';
import { LeaveAccrualService } from '../accrual.service';
import { LEAVE_ACCRUAL_QUEUE } from './leave-accrual.cron';

/** Worker-only consumer (registered in WorkerModule). */
@Processor(LEAVE_ACCRUAL_QUEUE)
export class LeaveAccrualCronProcessor extends WorkerHost {
  private readonly logger = new Logger(LeaveAccrualCronProcessor.name);

  constructor(
    private readonly sweep: TenantSweepService,
    private readonly flags: FeatureFlagsService,
    private readonly clock: TenantClock,
    private readonly accrual: LeaveAccrualService,
  ) {
    super();
  }

  /** One tenant failing does not stop the others; the job then fails so it is noticed. */
  async process() {
    const failed: string[] = [];
    for (const tenant of await this.sweep.getActiveTenants()) {
      try {
        if (!(await this.flags.isEnabled(tenant.id, 'leave'))) continue;
        const context = { tenantId: tenant.id, schemaName: tenant.schemaName };
        await this.accrual.run(context, await this.clock.today(context));
      } catch (e) {
        this.logger.error(
          `Leave accrual failed for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Leave accrual failed for ${failed.length} tenants`);
  }
}
