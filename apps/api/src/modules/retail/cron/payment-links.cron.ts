import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { PAYMENT_LINK_JOB, PAYMENT_LINK_QUEUE } from './payment-links.types';

/** Keeps the one schedule that asks providers about unpaid links. Registered in the worker only. */
@Injectable()
export class PaymentLinksCron implements OnModuleInit {
  constructor(
    @InjectQueue(PAYMENT_LINK_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      PAYMENT_LINK_JOB,
      { pattern: this.config.getOrThrow<string>('PAYMENT_LINK_CRON') },
      { name: PAYMENT_LINK_JOB },
    );
  }
}
