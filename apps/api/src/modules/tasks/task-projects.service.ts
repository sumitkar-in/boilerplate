import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, count, eq, sql } from 'drizzle-orm';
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
import { highestSequence, requireProject } from './task-lookups';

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
    return projects.map((project) => ({
      ...project,
      starred: starred.has(project.id),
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
          lastSequence: await highestSequence(db, dto.code),
        })
        .returning();
      await seedStatuses(db, created.id);
      return created;
    });
    await this.invalidate(tenant);
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateTaskProjectDto) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, id);
      const reused =
        dto.code === undefined ? 0 : await highestSequence(db, dto.code);
      const [updated] = await db
        .update(taskProject)
        .set({
          name: dto.name,
          code: dto.code,
          description: dto.description,
          lastSequence: sql`greatest(${taskProject.lastSequence}, ${reused})`,
          updatedAt: new Date(),
        })
        .where(eq(taskProject.id, id))
        .returning();
      return updated;
    });
    await this.invalidate(tenant);
    return row;
  }

  async setArchived(tenant: TenantContext, id: string, archived: boolean) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, id);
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
      await requireProject(db, id);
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
      await requireProject(db, id);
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
