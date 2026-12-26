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
  TASK_CSV_QUEUE,
  type TaskCsvExportResult,
  type TaskCsvJobData,
  type TaskCsvTenant,
} from './jobs/task-csv.types';

const JOB_RETENTION = { age: 24 * 60 * 60 };
const JOB_OPTIONS = {
  removeOnComplete: JOB_RETENTION,
  removeOnFail: JOB_RETENTION,
};

/** Producer side of the task CSV pipeline; the worker does the work. */
@Injectable()
export class TaskCsvService {
  constructor(
    @InjectQueue(TASK_CSV_QUEUE)
    private readonly queue: Queue<TaskCsvJobData>,
    private readonly storage: StorageService,
  ) {}

  async enqueueExport(
    tenant: TenantContext,
    projectId?: string,
    format: 'csv' | 'json' = 'csv',
  ) {
    const job = await this.queue.add(
      'export',
      { tenant: toJobTenant(tenant), projectId, format },
      JOB_OPTIONS,
    );
    return { jobId: String(job.id) };
  }

  async enqueueImport(tenant: TenantContext, projectId: string, csv: string) {
    const job = await this.queue.add(
      'import',
      { tenant: toJobTenant(tenant), projectId, csv },
      JOB_OPTIONS,
    );
    return { jobId: String(job.id) };
  }

  async getStatus(tenant: TenantContext, jobId: string) {
    const job = await this.ownedJob(tenant, jobId);
    return {
      jobId: String(job.id),
      type: job.name as 'export' | 'import',
      state: await job.getState(),
      result: (job.returnvalue as unknown) ?? null,
      error: job.failedReason ?? null,
    };
  }

  async getDownload(tenant: TenantContext, jobId: string) {
    const job = await this.ownedJob(tenant, jobId);
    if (job.name !== 'export' || (await job.getState()) !== 'completed')
      throw new BadRequestException('No export is ready for this job');
    const result = job.returnvalue as TaskCsvExportResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }

  private async ownedJob(tenant: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    // The file holds what its requester may see, so only they may read it.
    if (
      !job ||
      job.data.tenant.tenantId !== tenant.tenantId ||
      job.data.tenant.userId !== tenant.userId
    )
      throw new NotFoundException('Job not found');
    return job;
  }
}

function toJobTenant(tenant: TenantContext): TaskCsvTenant {
  return {
    tenantId: tenant.tenantId,
    tenantSlug: tenant.tenantSlug,
    schemaName: tenant.schemaName,
    userId: tenant.userId,
    role: tenant.role,
    roleKey: tenant.roleKey,
    isSuperAdmin: tenant.isSuperAdmin,
  };
}
