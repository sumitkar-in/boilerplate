import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, eq, getTableColumns, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { seesEveryProject } from './domain/access';
import { task } from './entities/task';
import { taskProject } from './entities/task-project';
import { taskProjectLink } from './entities/task-project-link';
import { taskStatus } from './entities/task-status';
import { holdsProjectRole } from './project-roles';
import { requireProject, requireTask } from './task-lookups';
import { visibleTasks } from './task-visibility';

/** Showing a task in projects other than its own. */
@Injectable()
export class TaskSharesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The other projects this task is shown in, of those the caller may see. */
  list(tenant: TenantContext, taskId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId);
      const mine = seesEveryProject(tenant)
        ? undefined
        : holdsProjectRole(taskProject.id, tenant.userId);
      const rows = await db
        .select({
          projectId: taskProject.id,
          name: taskProject.name,
          visibility: taskProject.visibility,
          held: mine ?? taskProject.id,
        })
        .from(taskProjectLink)
        .innerJoin(taskProject, eq(taskProject.id, taskProjectLink.projectId))
        .where(eq(taskProjectLink.taskId, taskId))
        .orderBy(asc(taskProject.name));
      return rows
        .filter((r) => r.visibility === 'open' || !mine || r.held === true)
        .map(({ projectId, name }) => ({ projectId, name }));
    });
  }

  add(tenant: TenantContext, taskId: string, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const row = await requireTask(db, tenant, taskId, 'edit');
      if (row.projectId === projectId)
        throw new ConflictException('The task already belongs there');
      await this.assertMayPublish(db, tenant, row.projectId);
      await requireProject(db, tenant, projectId, 'edit');
      await db
        .insert(taskProjectLink)
        .values({ taskId, projectId })
        .onConflictDoNothing();
      return { ok: true as const };
    });
  }

  /** Whoever may edit the task, or the project showing it, may take it out. */
  remove(tenant: TenantContext, taskId: string, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const row = await requireTask(db, tenant, taskId);
      try {
        await requireProject(db, tenant, projectId, 'edit');
      } catch {
        await requireTask(db, tenant, row.id, 'edit');
      }
      await db
        .delete(taskProjectLink)
        .where(
          and(
            eq(taskProjectLink.taskId, taskId),
            eq(taskProjectLink.projectId, projectId),
          ),
        );
      return { ok: true as const };
    });
  }

  /** Tasks of other projects that are shown in this one. */
  shownIn(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      return db
        .select({
          ...getTableColumns(task),
          statusName: taskStatus.name,
        })
        .from(taskProjectLink)
        .innerJoin(task, eq(task.id, taskProjectLink.taskId))
        .leftJoin(
          taskStatus,
          and(
            eq(taskStatus.projectId, task.projectId),
            eq(taskStatus.key, task.status),
          ),
        )
        .where(
          and(
            eq(taskProjectLink.projectId, projectId),
            isNull(task.archivedAt),
            visibleTasks(tenant),
          ),
        )
        .orderBy(asc(task.taskKey));
    });
  }

  /** Showing a private project's task elsewhere widens who sees it, so only its managers may. */
  private async assertMayPublish(
    db: NodePgDatabase,
    tenant: TenantContext,
    homeId: string,
  ) {
    const home = await requireProject(db, tenant, homeId, 'edit');
    if (home.visibility === 'private')
      await requireProject(db, tenant, homeId, 'manage');
  }
}
