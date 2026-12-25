import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const LEAVE_ACCRUAL_QUEUE = 'leave-accrual';

/** One schedule sweeps every tenant, so a tenant given Leave later needs no registration. */
@Injectable()
export class LeaveAccrualCron implements OnModuleInit {
  constructor(
    @InjectQueue(LEAVE_ACCRUAL_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      LEAVE_ACCRUAL_QUEUE,
      { pattern: this.config.getOrThrow<string>('LEAVE_ACCRUAL_CRON') },
      { name: LEAVE_ACCRUAL_QUEUE },
    );
  }
}
