import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { BudgetAlertsService } from '../budget-alerts.service';
import { TenantClock } from '../../../core/tenants/tenant-clock';
import { ReportSchedulesService } from '../report-schedules.service';
import { OverdueRemindersService } from '../overdue-reminders.service';
import { OVERDUE_REMINDERS_QUEUE } from './overdue-reminders.types';

/** Worker-only consumer (registered in WorkerModule, never in the API process). */
@Processor(OVERDUE_REMINDERS_QUEUE)
export class OverdueRemindersCronProcessor extends WorkerHost {
  private readonly logger = new Logger(OverdueRemindersCronProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly reminders: OverdueRemindersService,
    private readonly budgetAlerts: BudgetAlertsService,
    private readonly reportMail: ReportSchedulesService,
    private readonly clock: TenantClock,
  ) {
    super();
  }

  /** One tenant failing does not stop the others; the job then fails so it is noticed. */
  async process(): Promise<{ queued: number }> {
    let queued = 0;
    let failed = 0;
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (
        !(await this.featureFlags.isEnabled(tenant.id, 'accounting')) ||
        !(await this.featureFlags.isEnabled(tenant.id, 'notifications'))
      )
        continue;
      const context = {
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        schemaName: tenant.schemaName,
        enabledFeatures: new Set(['accounting', 'notifications']),
        permissions: new Set<string>(),
      } as unknown as TenantContext;
      try {
        const today = await this.clock.today(context);
        queued += await this.reminders.run(context, today);
        await this.budgetAlerts.run(context);
        await this.reportMail.run(context, today);
      } catch (e) {
        this.logger.error(
          `Could not remind for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed += 1;
      }
    }
    this.logger.log(`Overdue reminders queued: ${queued}`);
    if (failed) throw new Error(`Could not remind ${failed} tenants`);
    return { queued };
  }
}
