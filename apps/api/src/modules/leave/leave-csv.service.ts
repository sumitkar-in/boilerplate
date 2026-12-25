import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  LEAVE_CSV_QUEUE,
  type LeaveCsvJobData,
  type LeaveCsvResult,
} from './jobs/leave-csv.types';

const JOB_RETENTION = { age: 24 * 60 * 60 };

/** Queues the balance report export; the worker writes the file. */
@Injectable()
export class LeaveCsvService {
  constructor(
    @InjectQueue(LEAVE_CSV_QUEUE)
    private readonly queue: Queue<LeaveCsvJobData>,
    private readonly storage: StorageService,
  ) {}

  async enqueue(tenant: TenantContext, year: number) {
    const { tenantId, tenantSlug, schemaName } = tenant;
    const job = await this.queue.add(
      'export',
      { tenant: { tenantId, tenantSlug, schemaName }, year },
      { removeOnComplete: JOB_RETENTION, removeOnFail: JOB_RETENTION },
    );
    return { jobId: String(job.id) };
  }

  private async owned(tenant: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.data.tenant.tenantId !== tenant.tenantId)
      throw new NotFoundException('Job not found');
    return job;
  }

  async status(tenant: TenantContext, jobId: string) {
    const job = await this.owned(tenant, jobId);
    return {
      state: await job.getState(),
      error: job.failedReason ?? null,
    };
  }

  async download(tenant: TenantContext, jobId: string) {
    const job = await this.owned(tenant, jobId);
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('Export is not finished yet');
    const result = job.returnvalue as LeaveCsvResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
