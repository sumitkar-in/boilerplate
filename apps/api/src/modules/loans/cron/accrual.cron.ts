import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { LifecycleService } from '../lifecycle.service';

/** The nil UUID stands for the system when a job, not a person, posts. */
const SYSTEM_USER = '00000000-0000-0000-0000-000000000000';
const JOB = 'loans-accrual';

/**
 * Posts interest for every tenant that has loans on, through the last day of the previous month. The schedule is
 * `LOANS_ACCRUAL_CRON`; the key makes a re-run a no-op.
 */
@Injectable()
export class AccrualCron implements OnModuleInit {
  private readonly log = new Logger(AccrualCron.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly lifecycle: LifecycleService,
    private readonly registry: SchedulerRegistry,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const job = new CronJob(
      this.config.getOrThrow<string>('LOANS_ACCRUAL_CRON'),
      () => void this.run(),
    );
    this.registry.addCronJob(JOB, job);
    job.start();
  }

  async run(now = new Date()) {
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0))
      .toISOString()
      .slice(0, 10);
    for (const t of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(t.id, 'loans'))) continue;
      try {
        await this.lifecycle.accrue(
          {
            tenantId: t.id,
            tenantSlug: t.slug,
            schemaName: t.schemaName,
            userId: SYSTEM_USER,
            role: 'admin',
            roleKey: 'admin',
            permissions: new Set(['loans:*']),
            enabledFeatures: new Set(['loans', 'accounting']),
            sessionType: 'tenant',
            isSuperAdmin: false,
          },
          { periodEnd: end, idempotencyKey: `cron-${end}` },
        );
      } catch (e) {
        this.log.error(`Accrual failed for ${t.slug}: ${(e as Error).message}`);
      }
    }
  }
}
