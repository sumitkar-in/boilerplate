import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { hasPermission } from '../../core/rbac/permissions';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CRM_CSV_QUEUE,
  type CrmCsvExportResource,
  type CrmCsvExportResult,
  type CrmCsvImportResource,
  type CrmCsvJobData,
  type CrmCsvTenant,
} from './jobs/crm-csv.types';

const JOB_RETENTION = { age: 24 * 60 * 60 };

/**
 * Producer side of CRM CSV import/export. The work runs in the BullMQ worker (jobs/crm-csv.processor.ts),
 * never in the API process. Permission is checked here per resource because the resource is in the body.
 */
@Injectable()
export class CrmCsvService {
  constructor(
    @InjectQueue(CRM_CSV_QUEUE) private readonly queue: Queue<CrmCsvJobData>,
    private readonly storage: StorageService,
  ) {}

  private jobTenant(t: TenantContext): CrmCsvTenant {
    return {
      tenantId: t.tenantId,
      tenantSlug: t.tenantSlug,
      schemaName: t.schemaName,
      userId: t.userId,
    };
  }

  private require(
    t: TenantContext,
    resource: string,
    action: 'read' | 'create',
  ) {
    if (!hasPermission(t.permissions, `crm:${resource}:${action}`)) {
      throw new ForbiddenException(
        `Requires permission: crm:${resource}:${action}`,
      );
    }
  }

  async enqueueExport(
    t: TenantContext,
    resource: CrmCsvExportResource,
    query: object = {},
  ) {
    this.require(t, resource, 'read');
    const job = await this.queue.add(
      'export',
      { tenant: this.jobTenant(t), resource, query },
      { removeOnComplete: JOB_RETENTION, removeOnFail: JOB_RETENTION },
    );
    return { jobId: String(job.id) };
  }

  async enqueueImport(
    t: TenantContext,
    resource: CrmCsvImportResource,
    csv: string,
  ) {
    this.require(t, resource, 'create');
    const job = await this.queue.add(
      'import',
      { tenant: this.jobTenant(t), resource, csv },
      { removeOnComplete: JOB_RETENTION, removeOnFail: JOB_RETENTION },
    );
    return { jobId: String(job.id) };
  }

  private async ownedJob(t: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.data.tenant.tenantId !== t.tenantId)
      throw new NotFoundException('Job not found');
    return job;
  }

  async status(t: TenantContext, jobId: string) {
    const job = await this.ownedJob(t, jobId);
    return {
      jobId: String(job.id),
      type: job.name as 'export' | 'import',
      resource: job.data.resource,
      state: await job.getState(),
      progress: typeof job.progress === 'number' ? job.progress : 0,
      result: (job.returnvalue as unknown) ?? null,
      error: job.failedReason ?? null,
    };
  }

  async download(t: TenantContext, jobId: string) {
    const job = await this.ownedJob(t, jobId);
    if (job.name !== 'export')
      throw new BadRequestException('Not an export job');
    this.require(t, job.data.resource, 'read');
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('Export is not finished yet');
    const result = job.returnvalue as CrmCsvExportResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
