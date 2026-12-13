import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { StorageService } from '../storage/storage.service';
import type { TenantContext } from '../tenants/tenant-context';
import type { AuditFilterDto } from './audit-trail.dto';
import {
  AUDIT_EXPORT_LIMITS,
  AUDIT_EXPORT_QUEUE,
  type AuditExportJobData,
  type AuditExportResult,
} from './audit-export.types';

const retention = { age: AUDIT_EXPORT_LIMITS.jobRetentionSeconds };

/** Producer side of the audit trail export; the file is built in the worker, never in the API process. */
@Injectable()
export class AuditExportService {
  constructor(
    @InjectQueue(AUDIT_EXPORT_QUEUE)
    private readonly queue: Queue<AuditExportJobData>,
    private readonly storage: StorageService,
  ) {}

  async enqueue(t: TenantContext, filter: AuditFilterDto) {
    const job = await this.queue.add(
      'export',
      { tenantId: t.tenantId, userId: t.userId, filter },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  private async owned(t: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.data.tenantId !== t.tenantId)
      throw new NotFoundException('Job not found');
    return job;
  }

  async status(t: TenantContext, jobId: string) {
    const job = await this.owned(t, jobId);
    return {
      jobId: String(job.id),
      state: await job.getState(),
      progress: typeof job.progress === 'number' ? job.progress : 0,
      result: (job.returnvalue as AuditExportResult | undefined) ?? null,
      error: job.failedReason ?? null,
    };
  }

  async download(t: TenantContext, jobId: string) {
    const job = await this.owned(t, jobId);
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('Export is not finished yet');
    const result = job.returnvalue as AuditExportResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
