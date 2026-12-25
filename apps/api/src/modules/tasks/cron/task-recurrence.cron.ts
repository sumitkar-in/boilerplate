import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  TASK_RECURRENCE_JOB,
  TASK_RECURRENCE_QUEUE,
} from './task-recurrence.types';

/** Keeps one schedule for making repeating tasks across all tenants. */
@Injectable()
export class TaskRecurrenceCron implements OnModuleInit {
  constructor(
    @InjectQueue(TASK_RECURRENCE_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      TASK_RECURRENCE_JOB,
      { pattern: this.config.getOrThrow<string>('TASKS_RECURRENCE_CRON') },
      { name: TASK_RECURRENCE_JOB },
    );
  }
}
