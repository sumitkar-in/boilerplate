import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { LEDGER_VERIFY_JOB, LEDGER_VERIFY_QUEUE } from './ledger-verify.types';

/**
 * Keeps one schedule for the nightly books verifier. One job sweeps all tenants, so a tenant created or given
 * accounting later is covered without registering anything.
 */
@Injectable()
export class LedgerVerifyCron implements OnModuleInit {
  constructor(
    @InjectQueue(LEDGER_VERIFY_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      LEDGER_VERIFY_JOB,
      { pattern: this.config.getOrThrow<string>('ACCOUNTING_VERIFY_CRON') },
      { name: LEDGER_VERIFY_JOB },
    );
  }
}
