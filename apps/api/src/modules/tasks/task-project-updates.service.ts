import {
  TASK_UPDATE_LIMITS,
  type TaskProjectUpdates,
} from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { accessLevel, allows } from './domain/access';
import { projectRole } from './project-roles';
import type { CreateProjectUpdateDto } from './dto/project-update.dto';
import { taskProjectUpdate } from './entities/task-project-update';
import { requireProject } from './task-lookups';
import { TaskPeopleService } from './task-people.service';

/** Status reports on a project: anyone who sees it reads them, its managers write them. */
@Injectable()
export class TaskProjectUpdatesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly people: TaskPeopleService,
  ) {}

  async list(
    tenant: TenantContext,
    projectId: string,
  ): Promise<TaskProjectUpdates> {
    const { rows, canPost } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const project = await requireProject(db, tenant, projectId);
        const role = await projectRole(db, projectId, tenant.userId);
        return {
          canPost: allows(
            accessLevel(project.visibility, role, tenant),
            'manage',
          ),
          rows: await db
            .select()
            .from(taskProjectUpdate)
            .where(eq(taskProjectUpdate.projectId, projectId))
            .orderBy(desc(taskProjectUpdate.createdAt))
            .limit(TASK_UPDATE_LIMITS.shown),
        };
      },
    );
    const names = await this.people.userNames(rows.map((r) => r.authorUserId));
    return {
      canPost,
      rows: rows.map((r) => ({
        id: r.id,
        health: r.health,
        body: r.body,
        authorName: names.get(r.authorUserId) ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  create(
    tenant: TenantContext,
    projectId: string,
    dto: CreateProjectUpdateDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const [row] = await db
        .insert(taskProjectUpdate)
        .values({ ...dto, projectId, authorUserId: tenant.userId })
        .returning({ id: taskProjectUpdate.id });
      return row;
    });
  }
}
