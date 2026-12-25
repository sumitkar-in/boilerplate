import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { SALES_RECURRING_JOB, SALES_RECURRING_QUEUE } from './recurring.types';

/** Keeps the one schedule that raises due recurring invoices. Registered in the worker only. */
@Injectable()
export class RecurringInvoicesCron implements OnModuleInit {
  constructor(
    @InjectQueue(SALES_RECURRING_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      SALES_RECURRING_JOB,
      { pattern: this.config.getOrThrow<string>('SALES_RECURRING_CRON') },
      { name: SALES_RECURRING_JOB },
    );
  }
}
