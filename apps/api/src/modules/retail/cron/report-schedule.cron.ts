import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  REPORT_SCHEDULE_JOB,
  REPORT_SCHEDULE_QUEUE,
} from './report-schedule.types';

/** Keeps the one schedule that looks for reports to mail. Registered in the worker only. */
@Injectable()
export class ReportScheduleCron implements OnModuleInit {
  constructor(
    @InjectQueue(REPORT_SCHEDULE_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      REPORT_SCHEDULE_JOB,
      { pattern: this.config.getOrThrow<string>('REPORT_SCHEDULE_CRON') },
      { name: REPORT_SCHEDULE_JOB },
    );
  }
}
