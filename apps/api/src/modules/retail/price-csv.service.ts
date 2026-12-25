import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  PRICE_CSV_LIMITS,
  PRICE_CSV_QUEUE,
  type PriceCsvActor,
  type PriceCsvJob,
} from './jobs/price-csv.types';

const retention = { age: PRICE_CSV_LIMITS.jobRetentionSeconds };

/** Queues special-price import and export; the worker does the work. */
@Injectable()
export class PriceCsvService {
  constructor(
    @InjectQueue(PRICE_CSV_QUEUE) private readonly queue: Queue<PriceCsvJob>,
  ) {}

  private actor(t: TenantContext): PriceCsvActor {
    return {
      tenantId: t.tenantId,
      tenantSlug: t.tenantSlug,
      schemaName: t.schemaName,
      userId: t.userId,
      role: t.role,
      roleKey: t.roleKey,
      permissions: [...t.permissions],
    };
  }

  async start(t: TenantContext, csv?: string) {
    const actor = this.actor(t);
    const job = await this.queue.add(
      'prices',
      csv === undefined
        ? { kind: 'export', actor }
        : { kind: 'import', actor, csv },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  /** Only the person who asked may read the outcome: an export holds the whole price list. */
  async status(t: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (
      !job ||
      job.data.actor.tenantId !== t.tenantId ||
      job.data.actor.userId !== t.userId
    )
      throw new NotFoundException('CSV job not found');
    const state = await job.getState();
    return {
      state,
      result: state === 'completed' ? (job.returnvalue as unknown) : undefined,
      failedReason: state === 'failed' ? job.failedReason : undefined,
    };
  }
}
