import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  OVERDUE_REMINDERS_JOB,
  OVERDUE_REMINDERS_QUEUE,
} from './overdue-reminders.types';

/**
 * Keeps one schedule for the daily overdue reminders. One job sweeps all tenants, so a tenant created or given
 * accounting later is covered without registering anything.
 */
@Injectable()
export class OverdueRemindersCron implements OnModuleInit {
  constructor(
    @InjectQueue(OVERDUE_REMINDERS_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      OVERDUE_REMINDERS_JOB,
      { pattern: this.config.getOrThrow<string>('ACCOUNTING_REMINDER_CRON') },
      { name: OVERDUE_REMINDERS_JOB },
    );
  }
}
