import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { PAYROLL_EVENTS } from '@boilerplate/contracts';
import { EventRegistry } from '../../core/events/event-registry.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { TenantsService } from '../../core/tenants/tenants.service';
import {
  NOTICE_JOB,
  NOTICE_JOB_OPTIONS,
  PAYROLL_CSV_QUEUE,
  type NoticeJobData,
} from './jobs/payroll-csv.types';

/** Hands the telling to the worker: one job per approved run, outside the relay's transaction. */
@Injectable()
export class PayslipNoticeHandler implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly features: FeatureFlagsService,
    private readonly tenants: TenantsService,
    @InjectQueue(PAYROLL_CSV_QUEUE)
    private readonly queue: Queue<NoticeJobData>,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: PAYROLL_EVENTS.approved,
      name: 'payroll.payslip-notice',
      featureKey: 'payroll',
      handle: async (event, ctx) => {
        const { runId, month } = event.payload as {
          runId: string;
          month: string;
        };
        if (!(await this.features.isEnabled(ctx.tenant.id, 'notifications')))
          return;
        const record = await this.tenants.findById(ctx.tenant.id);
        if (!record) return;
        await this.queue.add(
          NOTICE_JOB,
          {
            tenant: {
              tenantId: ctx.tenant.id,
              tenantSlug: record.slug,
              schemaName: ctx.tenant.schemaName,
            },
            runId,
            month,
          },
          { ...NOTICE_JOB_OPTIONS, jobId: `${NOTICE_JOB}-${runId}` },
        );
      },
    });
  }
}
