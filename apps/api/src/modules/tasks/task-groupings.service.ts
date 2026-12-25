import { TASK_GROUPING_LIMIT } from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  CreateTaskGroupingDto,
  UpdateTaskGroupingDto,
} from './dto/grouping.dto';
import { task } from './entities/task';
import { taskGrouping } from './entities/task-grouping';
import { visibleTasks } from './task-visibility';
import { requireProject } from './task-lookups';

/** Sections, components, categories, milestones and releases of a project, with how far each has got. */
@Injectable()
export class TaskGroupingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      const rows = await db
        .select()
        .from(taskGrouping)
        .where(eq(taskGrouping.projectId, projectId))
        .orderBy(asc(taskGrouping.dueDate), asc(taskGrouping.createdAt));
      const tasks = await db
        .select({
          sectionId: task.sectionId,
          componentId: task.componentId,
          categoryId: task.categoryId,
          milestoneId: task.milestoneId,
          releaseId: task.releaseId,
          total: count(),
          done: sql<number>`count(${task.completedAt})::int`,
        })
        .from(task)
        .where(
          and(
            eq(task.projectId, projectId),
            isNull(task.archivedAt),
            visibleTasks(tenant),
          ),
        )
        .groupBy(
          task.sectionId,
          task.componentId,
          task.categoryId,
          task.milestoneId,
          task.releaseId,
        );
      return rows.map((row) => {
        const mine = tasks.filter((t) => t[`${row.kind}Id`] === row.id);
        return {
          ...row,
          total: mine.reduce((sum, t) => sum + t.total, 0),
          done: mine.reduce((sum, t) => sum + t.done, 0),
        };
      });
    });
  }

  create(tenant: TenantContext, dto: CreateTaskGroupingDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, dto.projectId, 'edit');
      const [{ total }] = await db
        .select({ total: count() })
        .from(taskGrouping)
        .where(eq(taskGrouping.projectId, dto.projectId));
      if (total >= TASK_GROUPING_LIMIT)
        throw new ConflictException('This project has too many groups');
      const [row] = await db.insert(taskGrouping).values(dto).returning();
      return row;
    });
  }

  update(tenant: TenantContext, id: string, dto: UpdateTaskGroupingDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id);
      const [row] = await db
        .update(taskGrouping)
        .set({
          name: dto.name,
          dueDate: dto.dueDate,
          doneAt:
            dto.done === undefined ? undefined : dto.done ? sql`now()` : null,
        })
        .where(eq(taskGrouping.id, id))
        .returning();
      return row;
    });
  }

  /** Its tasks stay; they just leave the group. */
  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id);
      await db.delete(taskGrouping).where(eq(taskGrouping.id, id));
      return { ok: true as const };
    });
  }

  private async require(
    db: Parameters<typeof requireProject>[0],
    tenant: TenantContext,
    id: string,
  ) {
    const [row] = await db
      .select({ projectId: taskGrouping.projectId })
      .from(taskGrouping)
      .where(eq(taskGrouping.id, id));
    if (!row) throw new NotFoundException('Group not found');
    await requireProject(db, tenant, row.projectId, 'edit');
  }
}
