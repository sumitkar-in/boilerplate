import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  RECURRING_ENTRIES_JOB,
  RECURRING_ENTRIES_QUEUE,
} from './recurring-entries.types';

/**
 * Keeps one schedule for the recurring entries. One job sweeps all tenants, so a tenant created or given
 * accounting later is covered without registering anything.
 */
@Injectable()
export class RecurringEntriesCron implements OnModuleInit {
  constructor(
    @InjectQueue(RECURRING_ENTRIES_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      RECURRING_ENTRIES_JOB,
      { pattern: this.config.getOrThrow<string>('ACCOUNTING_RECURRING_CRON') },
      { name: RECURRING_ENTRIES_JOB },
    );
  }
}
