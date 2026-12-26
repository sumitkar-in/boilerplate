import {
  DOCUMENTS_FEATURE_KEY,
  TASK_DOCUMENT_LIMIT,
  type TaskDocumentLink,
} from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DocumentsService } from '../documents';
import { taskDocument } from './entities/task-document';
import { requireTask } from './task-lookups';

/** Wiki pages a task points at. A reader without the Documents module sees none of them. */
@Injectable()
export class TaskDocumentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly documents: DocumentsService,
  ) {}

  async list(
    tenant: TenantContext,
    taskId: string,
  ): Promise<TaskDocumentLink[]> {
    const rows = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId);
      return db
        .select({ id: taskDocument.documentId })
        .from(taskDocument)
        .where(eq(taskDocument.taskId, taskId));
    });
    if (!tenant.enabledFeatures.has(DOCUMENTS_FEATURE_KEY)) return [];
    // A page deleted since simply stops being listed.
    return this.documents.pageRefs(
      tenant,
      rows.map((r) => r.id),
    );
  }

  async add(tenant: TenantContext, taskId: string, documentId: string) {
    if (
      !tenant.enabledFeatures.has(DOCUMENTS_FEATURE_KEY) ||
      !(await this.documents.pageRefs(tenant, [documentId])).length
    )
      throw new NotFoundException('Page not found');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [{ linked }] = await db
        .select({ linked: count() })
        .from(taskDocument)
        .where(eq(taskDocument.taskId, taskId));
      if (linked >= TASK_DOCUMENT_LIMIT)
        throw new ConflictException('This task links enough pages');
      await db
        .insert(taskDocument)
        .values({ taskId, documentId, createdBy: tenant.userId })
        .onConflictDoNothing();
      return { documentId };
    });
  }

  remove(tenant: TenantContext, taskId: string, documentId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      await db
        .delete(taskDocument)
        .where(
          and(
            eq(taskDocument.taskId, taskId),
            eq(taskDocument.documentId, documentId),
          ),
        );
      return { documentId };
    });
  }
}
