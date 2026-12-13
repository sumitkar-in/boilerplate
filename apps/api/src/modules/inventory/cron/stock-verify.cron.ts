import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { STOCK_VERIFY_JOB, STOCK_VERIFY_QUEUE } from './stock-verify.types';

/** Keeps one schedule for the nightly inventory stock verifier across all tenants. */
@Injectable()
export class StockVerifyCron implements OnModuleInit {
  constructor(
    @InjectQueue(STOCK_VERIFY_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      STOCK_VERIFY_JOB,
      { pattern: this.config.getOrThrow<string>('INVENTORY_VERIFY_CRON') },
      { name: STOCK_VERIFY_JOB },
    );
  }
}
