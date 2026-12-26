import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const COMPLIANCE_REMINDER_QUEUE = 'compliance-reminder';

/** One schedule sweeps every tenant. */
@Injectable()
export class ComplianceReminderCron implements OnModuleInit {
  constructor(
    @InjectQueue(COMPLIANCE_REMINDER_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      COMPLIANCE_REMINDER_QUEUE,
      { pattern: this.config.getOrThrow<string>('PAYROLL_REMINDER_CRON') },
      { name: COMPLIANCE_REMINDER_QUEUE },
    );
  }
}
