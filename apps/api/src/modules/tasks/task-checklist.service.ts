import { TASK_LIMITS } from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UpdateChecklistItemDto } from './dto/checklist.dto';
import { taskChecklistItem } from './entities/task-checklist-item';
import { requireTask } from './task-lookups';

/** The small ticks inside one task. They are read with the task itself. */
@Injectable()
export class TaskChecklistService {
  constructor(private readonly tenantDb: TenantDbService) {}

  add(tenant: TenantContext, taskId: string, title: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [{ total }] = await db
        .select({ total: count() })
        .from(taskChecklistItem)
        .where(eq(taskChecklistItem.taskId, taskId));
      if (total >= TASK_LIMITS.checklistItems)
        throw new ConflictException('This checklist is full');
      const [row] = await db
        .insert(taskChecklistItem)
        .values({ taskId, title })
        .returning();
      return row;
    });
  }

  update(
    tenant: TenantContext,
    taskId: string,
    itemId: string,
    dto: UpdateChecklistItemDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [row] = await db
        .update(taskChecklistItem)
        .set({ title: dto.title, done: dto.done })
        .where(this.item(taskId, itemId))
        .returning();
      if (!row) throw new NotFoundException('Checklist item not found');
      return row;
    });
  }

  remove(tenant: TenantContext, taskId: string, itemId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const rows = await db
        .delete(taskChecklistItem)
        .where(this.item(taskId, itemId))
        .returning({ id: taskChecklistItem.id });
      if (!rows.length) throw new NotFoundException('Checklist item not found');
      return { ok: true as const };
    });
  }

  private item(taskId: string, itemId: string) {
    return and(
      eq(taskChecklistItem.id, itemId),
      eq(taskChecklistItem.taskId, taskId),
    );
  }
}
