import type { AccountingImportResource } from './jobs/accounting-csv.types';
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
  type AccountingExportFormat,
  type AccountingExportResource,
  type BankStatementJobData,
  type Gstr2bJobData,
} from './jobs/accounting-csv.types';
import { toJobTenant } from './jobs/job-tenant';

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

  private require(
    t: TenantContext,
    csvResource: AccountingExportResource,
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
    resource: AccountingExportResource,
    query: Record<string, unknown> = {},
    format: AccountingExportFormat = 'csv',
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
      { tenant: toJobTenant(t), resource, query: normalized, format },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  async enqueueImport(
    t: TenantContext,
    resource: AccountingImportResource,
    file: { csv: string } | { xlsx: string },
  ) {
    this.require(t, resource, 'create');
    const job = await this.queue.add(
      'import',
      { tenant: toJobTenant(t), resource, ...file },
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
      { ...data, tenant: toJobTenant(t), resource: 'bank-statements' },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  /** The controller has checked the permission and resolved the registration. */
  async enqueueGstr2b(
    t: TenantContext,
    data: Omit<Gstr2bJobData, 'tenant' | 'resource'>,
  ) {
    const job = await this.queue.add(
      'gstr-2b',
      { ...data, tenant: toJobTenant(t), resource: 'gstr-2b' },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  /**
   * Only the person who queued a job sees it: job ids are sequential, and an export holds what that person's
   * branches allow.
   */
  private async ownedJob(t: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (
      !job ||
      job.data.tenant.tenantId !== t.tenantId ||
      job.data.tenant.userId !== t.userId
    )
      throw new NotFoundException('Job not found');
    return job;
  }

  async status(t: TenantContext, jobId: string) {
    const job = await this.ownedJob(t, jobId);
    return {
      jobId: String(job.id),
      type: job.name as 'export' | 'import' | 'bank-statement' | 'gstr-2b',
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
    this.require(t, job.data.resource as AccountingExportResource, 'read');
    if ((await job.getState()) !== 'completed')
      throw new BadRequestException('Export is not finished yet');
    const result = job.returnvalue as AccountingCsvExportResult;
    const { buffer } = await this.storage.getFileBuffer(result.key);
    return { buffer, fileName: result.fileName };
  }
}
