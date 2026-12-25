import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { RETAIL_FEATURE_KEY } from '@boilerplate/contracts';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { ReportSchedulesService } from '../report-schedules.service';
import { REPORT_SCHEDULE_QUEUE } from './report-schedule.types';

/** Worker-only consumer. */
@Processor(REPORT_SCHEDULE_QUEUE)
export class ReportScheduleProcessor extends WorkerHost {
  private readonly logger = new Logger(ReportScheduleProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly schedules: ReportSchedulesService,
  ) {
    super();
  }

  async process() {
    const today = new Date().toISOString().slice(0, 10);
    let sent = 0;
    for (const t of await this.tenantSweep.getActiveTenants()) {
      // Mail goes through Notifications, so a tenant without it is passed over.
      if (
        !(await this.featureFlags.isEnabled(t.id, RETAIL_FEATURE_KEY)) ||
        !(await this.featureFlags.isEnabled(t.id, 'notifications'))
      )
        continue;
      try {
        sent += await this.schedules.run(
          { tenantId: t.id, tenantSlug: t.slug, schemaName: t.schemaName },
          today,
        );
      } catch (e) {
        this.logger.error(
          `Scheduled reports failed for tenant ${t.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return { sent };
  }
}
