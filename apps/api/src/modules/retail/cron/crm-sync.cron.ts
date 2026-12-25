import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { CRM_SYNC_JOB, CRM_SYNC_QUEUE } from './crm-sync.types';

/** Keeps the one schedule that sends changed customers. Registered in the worker only. */
@Injectable()
export class CrmSyncCron implements OnModuleInit {
  constructor(
    @InjectQueue(CRM_SYNC_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      CRM_SYNC_JOB,
      { pattern: this.config.getOrThrow<string>('CRM_SYNC_CRON') },
      { name: CRM_SYNC_JOB },
    );
  }
}
