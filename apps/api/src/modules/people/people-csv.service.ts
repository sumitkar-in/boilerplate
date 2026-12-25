import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  PEOPLE_CSV_QUEUE,
  type CsvJobTenant,
  type PeopleCsvExportJobData,
  type PeopleCsvExportResult,
  type PeopleCsvJobData,
} from './jobs/people-csv.types';

const JOB_RETENTION = { age: 24 * 60 * 60 };

/** Producer side of the People CSV pipeline: enqueues jobs and reports status. The worker does the work. */
@Injectable()
export class PeopleCsvService {
  constructor(
    @InjectQueue(PEOPLE_CSV_QUEUE)
    private readonly queue: Queue<PeopleCsvJobData>,
    private readonly storage: StorageService,
  ) {}

  private slice(t: TenantContext): CsvJobTenant {
    return {
      tenantId: t.tenantId,
      tenantSlug: t.tenantSlug,
      schemaName: t.schemaName,
    };
  }

  private async add(name: 'export' | 'import', data: PeopleCsvJobData) {
    const job = await this.queue.add(name, data, {
      removeOnComplete: JOB_RETENTION,
      removeOnFail: JOB_RETENTION,
    });
    return { jobId: String(job.id) };
  }

  enqueueExport(
    tenant: TenantContext,
    filter: Omit<PeopleCsvExportJobData, 'tenant' | 'seeSuspensions'>,
    seeSuspensions: boolean,
    branches: readonly string[] | null = null,
  ) {
    if (filter.status === 'suspended' && !seeSuspensions)
      throw new ForbiddenException('You may not see suspensions');
    return this.add('export', {
      tenant: this.slice(tenant),
      ...filter,
      seeSuspensions,
      branches: branches && [...branches],
      requestedBy: tenant.userId,
    });
  }

  enqueueImport(tenant: TenantContext, csv: string) {
    return this.add('import', { tenant: this.slice(tenant), csv });
  }

  /** A branch-limited caller reaches only the jobs they asked for. */
  private async owned(tenant: TenantContext, jobId: string, ownOnly = false) {
    const job = await this.queue.getJob(jobId);
    const requestedBy = (job?.data as { requestedBy?: string })?.requestedBy;
    if (
      !job ||
      job.data.tenant.tenantId !== tenant.tenantId ||
      (ownOnly && requestedBy !== tenant.userId)
    )
      throw new NotFoundException('Job not found');
    return job;
  }

  async status(tenant: TenantContext, jobId: string, ownOnly = false) {
    const job = await this.owned(tenant, jobId, ownOnly);
    return {
      jobId: String(job.id),
      type: job.name as 'export' | 'import',
      state: await job.getState(),
      progress: typeof job.progress === 'number' ? job.progress : 0,
      result: (job.returnvalue as unknown) ?? null,
      error: job.failedReason ?? null,
    };
  }

  async download(tenant: TenantContext, jobId: string, ownOnly = false) {
    const job = await this.owned(tenant, jobId, ownOnly);
    if (job.name !== 'export')
      throw new BadRequestException('Not an export job');
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('Export is not finished yet');
    const result = job.returnvalue as PeopleCsvExportResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
