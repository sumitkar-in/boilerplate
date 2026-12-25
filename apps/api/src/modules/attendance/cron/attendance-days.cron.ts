import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const ATTENDANCE_DAYS_QUEUE = 'attendance-days';
/** One person's dates, queued when something that decides them is approved. */
export const RECALCULATE_JOB = 'recalculate';

/** One schedule sweeps every tenant. */
@Injectable()
export class AttendanceDaysCron implements OnModuleInit {
  constructor(
    @InjectQueue(ATTENDANCE_DAYS_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      ATTENDANCE_DAYS_QUEUE,
      { pattern: this.config.getOrThrow<string>('ATTENDANCE_DAYS_CRON') },
      { name: ATTENDANCE_DAYS_QUEUE },
    );
  }
}
