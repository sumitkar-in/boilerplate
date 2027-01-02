import {
  TASK_TEMPLATE_LIMIT,
  type TaskTemplateKind,
} from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateTaskProjectDto } from './dto/project.dto';
import type { ProjectContent, TaskContent } from './domain/template';
import { taskCustomField } from './entities/task-custom-field';
import { taskGrouping } from './entities/task-grouping';
import { taskStatus } from './entities/task-status';
import { taskTemplate } from './entities/task-template';
import { contentOf } from './task-content';
import { requireProject, requireTask } from './task-lookups';
import { TaskProjectsService } from './task-projects.service';
import { TasksService } from './tasks.service';

/**
 * Templates are offered to everyone who can use Tasks, so only someone who manages the source project may make one:
 * that is who may decide to share what a private project holds.
 */
@Injectable()
export class TaskTemplatesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly projects: TaskProjectsService,
    private readonly tasks: TasksService,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: taskTemplate.id,
          kind: taskTemplate.kind,
          name: taskTemplate.name,
        })
        .from(taskTemplate)
        .orderBy(asc(taskTemplate.name)),
    );
  }

  fromTask(tenant: TenantContext, taskId: string, name: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const source = await requireTask(db, tenant, taskId, 'manage');
      if (source.restricted)
        throw new ConflictException(
          'A restricted task cannot be offered to everyone as a template',
        );
      return this.save(db, 'task', name, await contentOf(db, source));
    });
  }

  fromProject(tenant: TenantContext, projectId: string, name: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const project = await requireProject(db, tenant, projectId, 'manage');
      const statuses = await db
        .select()
        .from(taskStatus)
        .where(eq(taskStatus.projectId, projectId))
        .orderBy(asc(taskStatus.position));
      const fields = await db
        .select()
        .from(taskCustomField)
        .where(eq(taskCustomField.projectId, projectId))
        .orderBy(asc(taskCustomField.createdAt));
      const groups = await db
        .select()
        .from(taskGrouping)
        .where(eq(taskGrouping.projectId, projectId))
        .orderBy(asc(taskGrouping.createdAt));
      return this.save(db, 'project', name, {
        description: project.description,
        folder: project.folder,
        statuses: statuses.map((s) => ({
          key: s.key,
          name: s.name,
          category: s.category,
          position: s.position,
          wipLimit: s.wipLimit,
          allowedTo: s.allowedTo,
          requirements: s.requirements,
          requiresApproval: s.requiresApproval,
        })),
        customFields: fields.map((f) => ({
          fieldKey: f.fieldKey,
          label: f.label,
          type: f.type,
          options: f.options,
        })),
        groupings: groups.map((g) => ({ kind: g.kind, name: g.name })),
      });
    });
  }

  async createTask(tenant: TenantContext, id: string, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const content = (await this.require(db, id, 'task'))
        .content as TaskContent;
      return db.transaction((tx) =>
        this.tasks.insertFrom(tx, tenant, projectId, content),
      );
    });
  }

  async createProject(
    tenant: TenantContext,
    id: string,
    dto: CreateTaskProjectDto,
  ) {
    const content = await this.tenantDb.withTenantDb(
      tenant,
      async (db) =>
        (await this.require(db, id, 'project')).content as ProjectContent,
    );
    const project = await this.projects.create(tenant, {
      ...dto,
      description: dto.description ?? content.description,
      folder: dto.folder ?? content.folder,
    });
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // The template's workflow replaces the default one the new project was given.
        await tx.delete(taskStatus).where(eq(taskStatus.projectId, project.id));
        for (const status of content.statuses)
          await tx
            .insert(taskStatus)
            .values({ ...status, projectId: project.id } as never);
        for (const field of content.customFields)
          await tx
            .insert(taskCustomField)
            .values({ ...field, projectId: project.id } as never);
        for (const group of content.groupings)
          await tx
            .insert(taskGrouping)
            .values({ ...group, projectId: project.id } as never);
      }),
    );
    return project;
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .delete(taskTemplate)
        .where(eq(taskTemplate.id, id))
        .returning({ id: taskTemplate.id });
      if (!rows.length) throw new NotFoundException('Template not found');
      return { ok: true as const };
    });
  }

  private async require(
    db: NodePgDatabase,
    id: string,
    kind: TaskTemplateKind,
  ) {
    const [row] = await db
      .select()
      .from(taskTemplate)
      .where(and(eq(taskTemplate.id, id), eq(taskTemplate.kind, kind)));
    if (!row) throw new NotFoundException('Template not found');
    return row;
  }

  private async save(
    db: NodePgDatabase,
    kind: TaskTemplateKind,
    name: string,
    content: TaskContent | ProjectContent,
  ) {
    const [{ total }] = await db.select({ total: count() }).from(taskTemplate);
    if (total >= TASK_TEMPLATE_LIMIT)
      throw new ConflictException('There are too many templates');
    const [row] = await db
      .insert(taskTemplate)
      .values({ kind, name, content })
      .returning({
        id: taskTemplate.id,
        kind: taskTemplate.kind,
        name: taskTemplate.name,
      });
    return row;
  }
}
