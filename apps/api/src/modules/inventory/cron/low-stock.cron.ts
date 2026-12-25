import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { LOW_STOCK_JOB, LOW_STOCK_QUEUE } from './low-stock.types';

/** Keeps the one schedule that looks for low stock. Registered in the worker only. */
@Injectable()
export class LowStockCron implements OnModuleInit {
  constructor(
    @InjectQueue(LOW_STOCK_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      LOW_STOCK_JOB,
      { pattern: this.config.getOrThrow<string>('LOW_STOCK_CRON') },
      { name: LOW_STOCK_JOB },
    );
  }
}
