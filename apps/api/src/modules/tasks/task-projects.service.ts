import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, count, eq, sql, inArray } from 'drizzle-orm';
import { CACHE_TTLS, CacheService } from '../../core/cache/cache.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  CreateTaskProjectDto,
  UpdateTaskProjectDto,
} from './dto/project.dto';
import { taskProjectStar } from './entities/task-collab';
import { taskProject } from './entities/task-project';
import { task } from './entities/task';
import { seedStatuses } from './task-statuses.service';
import { accessLevel } from './domain/access';
import { rolesByProject } from './project-roles';
import {
  hiddenProjectIds,
  highestSequence,
  requireProject,
} from './task-lookups';
import { taskProjectLink } from './entities/task-project-link';
import { taskProjectMember } from './entities/task-project-member';

@Injectable()
export class TaskProjectsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly cache: CacheService,
  ) {}

  private cacheKey(tenant: TenantContext) {
    return `tenant:${tenant.tenantId}:tasks:projects`;
  }

  async list(tenant: TenantContext) {
    const projects = await this.cache.remember(
      this.cacheKey(tenant),
      CACHE_TTLS.medium,
      () =>
        this.tenantDb.withTenantDb(tenant, (db) =>
          db.select().from(taskProject).orderBy(asc(taskProject.name)),
        ),
    );
    const stars = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ projectId: taskProjectStar.projectId })
        .from(taskProjectStar)
        .where(eq(taskProjectStar.userId, tenant.userId)),
    );
    const starred = new Set(stars.map((row) => row.projectId));
    // The cached list is the same for everyone, so what each may see is taken out after it.
    const hidden = new Set(
      await this.tenantDb.withTenantDb(tenant, (db) =>
        hiddenProjectIds(db, tenant),
      ),
    );
    const roles = await this.tenantDb.withTenantDb(tenant, (db) =>
      rolesByProject(db, tenant.userId),
    );
    return projects
      .filter((p) => !hidden.has(p.id))
      .map((project) => ({
        ...project,
        starred: starred.has(project.id),
        access: accessLevel(project.visibility, roles.get(project.id), tenant),
      }));
  }

  async create(tenant: TenantContext, dto: CreateTaskProjectDto) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [created] = await db
        .insert(taskProject)
        .values({
          name: dto.name,
          code: dto.code,
          description: dto.description ?? '',
          visibility: dto.visibility,
          folder: dto.folder,
          lastSequence: await highestSequence(db, dto.code),
        })
        .returning();
      await seedStatuses(db, created.id);
      await db.insert(taskProjectMember).values({
        projectId: created.id,
        userId: tenant.userId,
        role: 'manager',
      });
      return created;
    });
    await this.invalidate(tenant);
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateTaskProjectDto) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const before = await requireProject(db, tenant, id, 'manage');
      const closing =
        dto.visibility === 'private' && before.visibility !== 'private';
      const reused =
        dto.code === undefined ? 0 : await highestSequence(db, dto.code);
      const [updated] = await db
        .update(taskProject)
        .set({
          name: dto.name,
          code: dto.code,
          description: dto.description,
          visibility: dto.visibility,
          folder: dto.folder,
          lastSequence: sql`greatest(${taskProject.lastSequence}, ${reused})`,
          updatedAt: new Date(),
        })
        .where(eq(taskProject.id, id))
        .returning();
      // Closing a project also ends the showing of its tasks elsewhere.
      if (closing)
        await db
          .delete(taskProjectLink)
          .where(
            inArray(
              taskProjectLink.taskId,
              db
                .select({ id: task.id })
                .from(task)
                .where(eq(task.projectId, id)),
            ),
          );
      // Whoever closes a project must still be able to open it.
      if (closing)
        await db
          .insert(taskProjectMember)
          .values({ projectId: id, userId: tenant.userId, role: 'manager' })
          .onConflictDoUpdate({
            target: [taskProjectMember.projectId, taskProjectMember.userId],
            set: { role: 'manager' },
          });
      return updated;
    });
    await this.invalidate(tenant);
    return row;
  }

  async setArchived(tenant: TenantContext, id: string, archived: boolean) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, id, 'manage');
      const [updated] = await db
        .update(taskProject)
        .set({
          archivedAt: archived ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(taskProject.id, id))
        .returning();
      return updated;
    });
    await this.invalidate(tenant);
    return row;
  }

  async remove(tenant: TenantContext, id: string) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, id, 'manage');
      const [{ total }] = await db
        .select({ total: count(task.id) })
        .from(task)
        .where(eq(task.projectId, id));
      if (total > 0)
        throw new ConflictException(
          'Project still has tasks. Archive it or delete its tasks first.',
        );
      await db.delete(taskProject).where(eq(taskProject.id, id));
    });
    await this.invalidate(tenant);
    return { ok: true as const };
  }

  async setStarred(tenant: TenantContext, id: string, starred: boolean) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, id);
      if (starred)
        await db
          .insert(taskProjectStar)
          .values({ userId: tenant.userId, projectId: id })
          .onConflictDoNothing();
      else
        await db
          .delete(taskProjectStar)
          .where(
            and(
              eq(taskProjectStar.userId, tenant.userId),
              eq(taskProjectStar.projectId, id),
            ),
          );
    });
    return { ok: true as const };
  }

  private async invalidate(tenant: TenantContext) {
    await this.cache.del(this.cacheKey(tenant));
  }
}
