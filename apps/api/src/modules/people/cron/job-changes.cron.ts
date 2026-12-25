import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const JOB_CHANGES_QUEUE = 'job-changes';

/** One schedule sweeps every tenant, so a new tenant needs no registration. */
@Injectable()
export class JobChangesCron implements OnModuleInit {
  constructor(
    @InjectQueue(JOB_CHANGES_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      JOB_CHANGES_QUEUE,
      { pattern: this.config.getOrThrow<string>('PEOPLE_JOB_CHANGES_CRON') },
      { name: JOB_CHANGES_QUEUE },
    );
  }
}
