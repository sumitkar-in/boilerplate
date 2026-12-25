import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import {
  CUSTOMER_MESSAGE_JOB,
  CUSTOMER_MESSAGE_QUEUE,
} from './customer-messages.types';

/** Keeps the one schedule that looks for customer messages to send. Registered in the worker only. */
@Injectable()
export class CustomerMessagesCron implements OnModuleInit {
  constructor(
    @InjectQueue(CUSTOMER_MESSAGE_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      CUSTOMER_MESSAGE_JOB,
      { pattern: this.config.getOrThrow<string>('CUSTOMER_MESSAGE_CRON') },
      { name: CUSTOMER_MESSAGE_JOB },
    );
  }
}
