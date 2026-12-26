import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { TenantClock } from '../../../core/tenants/tenant-clock';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { ComplianceService } from '../compliance.service';
import { COMPLIANCE_REMINDER_QUEUE } from './compliance-reminder.cron';

/** Worker-only consumer. */
@Processor(COMPLIANCE_REMINDER_QUEUE)
export class ComplianceReminderProcessor extends WorkerHost {
  private readonly logger = new Logger(ComplianceReminderProcessor.name);

  constructor(
    private readonly sweep: TenantSweepService,
    private readonly flags: FeatureFlagsService,
    private readonly clock: TenantClock,
    private readonly compliance: ComplianceService,
  ) {
    super();
  }

  async process() {
    const failed: string[] = [];
    for (const tenant of await this.sweep.getActiveTenants()) {
      try {
        if (!(await this.flags.isEnabled(tenant.id, 'payroll'))) continue;
        if (!(await this.flags.isEnabled(tenant.id, 'notifications'))) continue;
        const context = {
          tenantId: tenant.id,
          schemaName: tenant.schemaName,
          tenantSlug: tenant.slug,
          enabledFeatures: await this.flags.getEnabledFeatureKeys(tenant.id),
        } as TenantContext;
        await this.compliance.remind(context, await this.clock.today(context));
      } catch (e) {
        this.logger.error(
          `Compliance reminders failed for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(
        `Compliance reminders failed for ${failed.length} tenants`,
      );
  }
}
