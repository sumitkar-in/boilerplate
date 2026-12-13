import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { CsvQueryError, normalizeExportQuery } from './domain/csv-query';
import { hasPermission } from '../../core/rbac/permissions';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ACCOUNTING_CSV_LIMITS,
  ACCOUNTING_CSV_PERMISSION,
  ACCOUNTING_CSV_QUEUE,
  type AccountingCsvExportResult,
  type AccountingCsvJobData,
  type AccountingCsvResource,
  type BankStatementJobData,
  type AccountingCsvTenant,
} from './jobs/accounting-csv.types';

const retention = { age: ACCOUNTING_CSV_LIMITS.jobRetentionSeconds };

/**
 * Producer side of accounting CSV import and export. The work runs in the BullMQ worker
 * (jobs/accounting-csv.processor.ts), never in the API process. Permission is checked here per resource.
 */
@Injectable()
export class AccountingCsvService {
  constructor(
    @InjectQueue(ACCOUNTING_CSV_QUEUE)
    private readonly queue: Queue<AccountingCsvJobData>,
    private readonly storage: StorageService,
  ) {}

  private jobTenant(t: TenantContext): AccountingCsvTenant {
    return {
      tenantId: t.tenantId,
      tenantSlug: t.tenantSlug,
      schemaName: t.schemaName,
      userId: t.userId,
    };
  }

  private require(
    t: TenantContext,
    csvResource: AccountingCsvResource,
    action: 'read' | 'create',
  ) {
    const resource = ACCOUNTING_CSV_PERMISSION[csvResource];
    if (!hasPermission(t.permissions, `accounting:${resource}:${action}`)) {
      throw new ForbiddenException(
        `Requires permission: accounting:${resource}:${action}`,
      );
    }
  }

  async enqueueExport(
    t: TenantContext,
    resource: AccountingCsvResource,
    query: Record<string, unknown> = {},
  ) {
    this.require(t, resource, 'read');
    let normalized: Record<string, unknown>;
    try {
      normalized = normalizeExportQuery(query);
    } catch (e) {
      if (e instanceof CsvQueryError) throw new BadRequestException(e.message);
      throw e;
    }
    const job = await this.queue.add(
      'export',
      { tenant: this.jobTenant(t), resource, query: normalized },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  async enqueueImport(
    t: TenantContext,
    resource: AccountingCsvResource,
    csv: string,
  ) {
    this.require(t, resource, 'create');
    const job = await this.queue.add(
      'import',
      { tenant: this.jobTenant(t), resource, csv },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  /** The caller has already checked the account and the user's branches. */
  async enqueueStatement(
    t: TenantContext,
    data: Omit<BankStatementJobData, 'tenant' | 'resource'>,
  ) {
    const job = await this.queue.add(
      'bank-statement',
      { ...data, tenant: this.jobTenant(t), resource: 'bank-statements' },
      { removeOnComplete: retention, removeOnFail: retention },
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
      type: job.name as 'export' | 'import' | 'bank-statement',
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
    this.require(t, job.data.resource as AccountingCsvResource, 'read');
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('Export is not finished yet');
    const result = job.returnvalue as AccountingCsvExportResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
