import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  SUPPLIER_REMINDER_JOB,
  SUPPLIER_REMINDER_QUEUE,
} from './supplier-reminders.types';

/** Keeps the one schedule that looks for supplier bills falling due. Registered in the worker only. */
@Injectable()
export class SupplierRemindersCron implements OnModuleInit {
  constructor(
    @InjectQueue(SUPPLIER_REMINDER_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      SUPPLIER_REMINDER_JOB,
      { pattern: this.config.getOrThrow<string>('SUPPLIER_REMINDER_CRON') },
      { name: SUPPLIER_REMINDER_JOB },
    );
  }
}
