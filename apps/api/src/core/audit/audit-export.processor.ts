import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { AuditLogService } from '../common/audit-log.service';
import { toCsv } from '../common/csv';
import { StorageService } from '../storage/storage.service';
import {
  AUDIT_EXPORT_COLUMNS,
  AUDIT_EXPORT_LIMITS as L,
  AUDIT_EXPORT_QUEUE,
  type AuditExportJobData,
  type AuditExportResult,
} from './audit-export.types';

/** Builds the audit trail CSV in the worker process (it is not registered in the API). */
@Processor(AUDIT_EXPORT_QUEUE, { concurrency: L.concurrency })
export class AuditExportProcessor extends WorkerHost {
  private readonly logger = new Logger(AuditExportProcessor.name);

  constructor(
    private readonly audit: AuditLogService,
    private readonly storage: StorageService,
  ) {
    super();
  }

  async process(job: Job<AuditExportJobData>): Promise<AuditExportResult> {
    this.logger.log(`Processing audit export ${job.id}`);
    const { tenantId, userId, filter } = job.data;
    const rows: string[][] = [[...AUDIT_EXPORT_COLUMNS]];
    let truncated = false;
    for (let offset = 0; ; offset += L.pageSize) {
      const page = await this.audit.page(tenantId, {
        ...filter,
        limit: L.pageSize,
        offset,
      });
      for (const r of page.rows) {
        const meta = (r.metadata ?? {}) as { ip?: string };
        rows.push([
          String(r.seq ?? ''),
          r.createdAt.toISOString(),
          r.userEmail ?? '',
          r.action,
          r.entity ?? '',
          r.entityId ?? '',
          r.outcome ?? '',
          meta.ip ?? '',
          r.hash ?? '',
        ]);
      }
      await job.updateProgress(
        Math.min(
          99,
          Math.round(((rows.length - 1) / Math.max(1, page.total)) * 100),
        ),
      );
      if (rows.length - 1 >= L.maxRows) {
        truncated = page.total > rows.length - 1;
        break;
      }
      if (page.rows.length < L.pageSize) break;
    }
    const fileName = `audit-trail-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
    const uploaded = await this.storage.uploadFile({
      tenantId,
      path: `exports/${userId}/${fileName}`,
      content: Buffer.from(toCsv(rows), 'utf8'),
      contentType: 'text/csv',
    });
    await job.updateProgress(100);
    return {
      key: uploaded.key,
      fileName,
      rowCount: rows.length - 1,
      truncated,
    };
  }
}
