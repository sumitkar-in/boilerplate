import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { TenantClock } from '../../../core/tenants/tenant-clock';
import { EmployeesService } from '../../employees';
import { CaptureService } from '../capture.service';
import { AttendanceDaysService } from '../days.service';
import { ShortageAlertsService } from '../shortage-alerts.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { ATTENDANCE_DAYS_QUEUE, RECALCULATE_JOB } from './attendance-days.cron';

type OneRange = {
  tenantId: string;
  schemaName: string;
  employeeId: string;
  from: string;
  to: string;
};

/** Worker-only consumer: rebuilds the last few days, so absences and late leave show without anyone asking. */
@Processor(ATTENDANCE_DAYS_QUEUE)
export class AttendanceDaysProcessor extends WorkerHost {
  private readonly logger = new Logger(AttendanceDaysProcessor.name);

  constructor(
    private readonly sweep: TenantSweepService,
    private readonly flags: FeatureFlagsService,
    private readonly clock: TenantClock,
    private readonly employees: EmployeesService,
    private readonly days: AttendanceDaysService,
    private readonly config: ConfigService,
    private readonly capture: CaptureService,
    private readonly shortages: ShortageAlertsService,
  ) {
    super();
  }

  async process(job: Job<Partial<OneRange>>) {
    if (job.name === RECALCULATE_JOB) {
      const { employeeId, from, to, ...tenant } = job.data as OneRange;
      await this.days.recalculate(tenant, [employeeId], from, to);
      return;
    }
    const back = Number(this.config.getOrThrow('ATTENDANCE_RECALC_DAYS'));
    const failed: string[] = [];
    for (const tenant of await this.sweep.getActiveTenants()) {
      try {
        if (!(await this.flags.isEnabled(tenant.id, 'attendance'))) continue;
        const context = { tenantId: tenant.id, schemaName: tenant.schemaName };
        const today = await this.clock.today(context);
        const from = new Date(Date.parse(today) - back * 86_400_000)
          .toISOString()
          .slice(0, 10);
        await this.capture.purge(context);
        const ids = await this.employees.allIds(context);
        await this.days.recalculate(context, ids, from, today);
        if (await this.flags.isEnabled(tenant.id, 'notifications'))
          await this.shortages.run(
            {
              ...context,
              tenantSlug: tenant.slug,
              enabledFeatures: await this.flags.getEnabledFeatureKeys(
                tenant.id,
              ),
            } as TenantContext,
            today,
          );
      } catch (e) {
        this.logger.error(
          `Attendance recalculation failed for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Attendance failed for ${failed.length} tenants`);
  }
}
