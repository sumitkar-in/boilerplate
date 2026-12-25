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
  INVENTORY_CSV_LIMITS,
  INVENTORY_CSV_PERMISSION,
  INVENTORY_CSV_QUEUE,
  type InventoryCsvExportResult,
  type InventoryCsvJobData,
  type InventoryCsvResource,
  type InventoryCsvTenant,
} from './jobs/inventory-csv.types';

const retention = { age: INVENTORY_CSV_LIMITS.jobRetentionSeconds };

/** Producer side of inventory CSV import and export. Work runs in BullMQ worker. */
@Injectable()
export class InventoryCsvService {
  constructor(
    @InjectQueue(INVENTORY_CSV_QUEUE)
    private readonly queue: Queue<InventoryCsvJobData>,
    private readonly storage: StorageService,
  ) {}

  private jobTenant(t: TenantContext): InventoryCsvTenant {
    return {
      tenantId: t.tenantId,
      tenantSlug: t.tenantSlug,
      schemaName: t.schemaName,
      userId: t.userId,
      role: t.role,
      roleKey: t.roleKey,
      sessionType: t.sessionType,
      isSuperAdmin: t.isSuperAdmin,
      permissions: [...t.permissions],
      enabledFeatures: [...t.enabledFeatures],
    };
  }

  private require(
    t: TenantContext,
    csvResource: InventoryCsvResource,
    action: 'read' | 'create',
  ) {
    const resource = INVENTORY_CSV_PERMISSION[csvResource];
    if (!hasPermission(t.permissions, `inventory:${resource}:${action}`)) {
      throw new ForbiddenException(
        `Requires permission: inventory:${resource}:${action}`,
      );
    }
  }

  async enqueueExport(
    t: TenantContext,
    resource: InventoryCsvResource,
    query: Record<string, unknown> = {},
  ) {
    if (resource === 'opening-stock') {
      throw new BadRequestException('Opening stock cannot be exported as CSV');
    }
    this.require(t, resource, 'read');
    const job = await this.queue.add(
      'export',
      { kind: 'export', tenant: this.jobTenant(t), resource, query },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  async enqueueImport(
    t: TenantContext,
    resource: InventoryCsvResource,
    csv: string,
  ) {
    if (resource === 'stock-on-hand') {
      throw new BadRequestException('Stock on hand cannot be imported as CSV');
    }
    this.require(t, resource, 'create');
    const job = await this.queue.add(
      'import',
      { kind: 'import', tenant: this.jobTenant(t), resource, csv },
      { removeOnComplete: retention, removeOnFail: retention },
    );
    return { jobId: String(job.id) };
  }

  async status(t: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.data.tenant.tenantId !== t.tenantId) {
      throw new NotFoundException('CSV job not found');
    }
    const state = await job.getState();
    return {
      jobId: String(job.id),
      state,
      progress: job.progress,
      result: state === 'completed' ? (job.returnvalue as unknown) : undefined,
      failedReason: state === 'failed' ? job.failedReason : undefined,
    };
  }

  async download(t: TenantContext, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.data.tenant.tenantId !== t.tenantId) {
      throw new NotFoundException('CSV job not found');
    }
    const state = await job.getState();
    if (state !== 'completed' || !job.returnvalue) {
      throw new BadRequestException('Export job is not complete');
    }
    const res = job.returnvalue as unknown as InventoryCsvExportResult;
    const { buffer } = await this.storage.getFileBuffer(res.key);
    return { filename: res.filename, buffer };
  }
}
