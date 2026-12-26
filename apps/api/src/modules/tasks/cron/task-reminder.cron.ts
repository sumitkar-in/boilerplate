import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  TASK_PERSONAL_REMINDER_JOB,
  TASK_REMINDER_JOB,
  TASK_REMINDER_QUEUE,
  TASK_RULE_JOB,
} from './task-reminder.types';

/** Keeps one schedule for due-date reminders across all tenants. */
@Injectable()
export class TaskReminderCron implements OnModuleInit {
  constructor(
    @InjectQueue(TASK_REMINDER_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      TASK_REMINDER_JOB,
      { pattern: this.config.getOrThrow<string>('TASKS_REMINDER_CRON') },
      { name: TASK_REMINDER_JOB },
    );
    // A chosen time needs a far finer sweep than the daily due-date one.
    await this.queue.upsertJobScheduler(
      TASK_PERSONAL_REMINDER_JOB,
      {
        pattern: this.config.getOrThrow<string>('TASKS_PERSONAL_REMINDER_CRON'),
      },
      { name: TASK_PERSONAL_REMINDER_JOB },
    );
    await this.queue.upsertJobScheduler(
      TASK_RULE_JOB,
      { pattern: this.config.getOrThrow<string>('TASKS_RULE_CRON') },
      { name: TASK_RULE_JOB },
    );
  }
}
