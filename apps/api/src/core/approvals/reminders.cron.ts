import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { TenantSweepService } from '../scheduling/tenant-sweep.service';
import { ApprovalRemindersService } from './reminders.service';

export const APPROVAL_REMINDERS_QUEUE = 'approval-reminders';

/** One schedule sweeps every tenant, so a new tenant needs no registration. */
@Injectable()
export class ApprovalRemindersCron implements OnModuleInit {
  constructor(
    @InjectQueue(APPROVAL_REMINDERS_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      APPROVAL_REMINDERS_QUEUE,
      { pattern: this.config.getOrThrow<string>('APPROVALS_SWEEP_CRON') },
      { name: APPROVAL_REMINDERS_QUEUE },
    );
  }
}

/** Worker-only consumer. */
@Processor(APPROVAL_REMINDERS_QUEUE)
export class ApprovalRemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(ApprovalRemindersProcessor.name);

  constructor(
    private readonly sweepService: TenantSweepService,
    private readonly flags: FeatureFlagsService,
    private readonly reminders: ApprovalRemindersService,
  ) {
    super();
  }

  /** One tenant failing does not stop the others; the job then fails so it is noticed. */
  async process() {
    const failed: string[] = [];
    for (const tenant of await this.sweepService.getActiveTenants()) {
      try {
        const people = await this.flags.isEnabled(tenant.id, 'people');
        await this.reminders.sweep({
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          schemaName: tenant.schemaName,
          enabledFeatures: new Set(people ? ['people'] : []),
        });
      } catch (e) {
        this.logger.error(
          `Approval sweep failed for tenant ${tenant.id}: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Approval sweep failed for ${failed.length} tenants`);
  }
}
