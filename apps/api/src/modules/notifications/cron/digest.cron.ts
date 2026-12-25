import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue } from 'bullmq';
import { notificationConfig } from '../../../core/config/notification.config';
import { DIGEST_JOB, DIGEST_QUEUE } from '../jobs/digest.types';

/** Keeps one schedule that looks for due digests across all tenants. Worker only. */
@Injectable()
export class DigestCron implements OnModuleInit {
  constructor(
    @InjectQueue(DIGEST_QUEUE) private readonly queue: Queue,
    @Inject(notificationConfig.KEY)
    private readonly config: ConfigType<typeof notificationConfig>,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      DIGEST_JOB,
      { pattern: this.config.digestCron },
      { name: DIGEST_JOB },
    );
  }
}
