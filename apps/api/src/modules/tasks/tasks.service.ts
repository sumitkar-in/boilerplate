import { TASK_DONE_STATUS, TASK_EVENTS } from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq, inArray, isNull, lt, max, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { resolveAssignment, unique } from './domain/assignees';
import {
  cleanCustomFields,
  CustomFieldError,
} from './domain/custom-field-values';
import {
  describeChanges,
  formatTaskKey,
  positionBetween,
  reaches,
} from './domain/task-rules';
import type { CreateTaskDto } from './dto/create-task.dto';
import type { QueryTasksDto } from './dto/query-tasks.dto';
import type {
  BulkUpdateTasksDto,
  MoveTaskDto,
  UpdateTaskDto,
} from './dto/task-actions.dto';
import { taskActivity } from './entities/task-activity';
import { taskCustomField } from './entities/task-custom-field';
import { taskProject } from './entities/task-project';
import { taskSprint } from './entities/task-sprint';
import { task } from './entities/task';
import { requireProject, requireTask } from './task-lookups';
import { TaskPeopleService } from './task-people.service';

type TaskRow = typeof task.$inferSelect;
type TaskValues = Partial<typeof task.$inferInsert>;

const listConfig: ListQueryConfig = {
  fields: {
    taskKey: task.taskKey,
    projectId: task.projectId,
    sprintId: task.sprintId,
    title: task.title,
    description: task.description,
    type: task.type,
    status: task.status,
    priority: task.priority,
    storyPoints: task.storyPoints,
    position: task.position,
    dueDate: task.dueDate,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  },
  searchFields: ['taskKey', 'title', 'description'],
  customFieldsColumn: task.customFields,
  defaultSort: { field: 'updatedAt', direction: 'desc' },
};

const hasAny = (
  column: typeof task.assigneeIds | typeof task.watcherIds,
  ids: string[],
): SQL =>
  sql`${column} ?| array[${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::text[]`;

@Injectable()
export class TasksService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly people: TaskPeopleService,
  ) {}

  findAll(tenant: TenantContext, query: QueryTasksDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const extra = await this.conditions(db, tenant, query);
      return listAndCount(db, task, query, listConfig, extra);
    });
  }

  async conditions(
    db: NodePgDatabase,
    tenant: Pick<TenantContext, 'userId'>,
    query: Partial<QueryTasksDto>,
  ): Promise<SQL[]> {
    const extra: SQL[] = [];
    if (query.projectId) extra.push(eq(task.projectId, query.projectId));
    if (query.sprintId) extra.push(eq(task.sprintId, query.sprintId));
    if (query.parentId) extra.push(eq(task.parentId, query.parentId));
    if (query.status) extra.push(eq(task.status, query.status));
    if (query.priority) extra.push(eq(task.priority, query.priority));
    if (query.type) extra.push(eq(task.type, query.type));
    if (query.assigneeId)
      extra.push(hasAny(task.assigneeIds, [query.assigneeId]));
    if (query.assigneeIds?.length)
      extra.push(hasAny(task.assigneeIds, query.assigneeIds));
    if (query.watcherId) extra.push(hasAny(task.watcherIds, [query.watcherId]));
    if (query.label) extra.push(sql`${task.labels} ? ${query.label}`);
    if (query.mine) {
      const me = await this.people.employeeIdFor(db, tenant.userId);
      extra.push(me ? hasAny(task.assigneeIds, [me]) : sql`false`);
    }
    if (query.overdue)
      extra.push(lt(task.dueDate, startOfToday()), isNull(task.completedAt));
    return extra;
  }

  create(tenant: TenantContext, dto: CreateTaskDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.insert(tx, tenant.userId, dto)),
    );
  }

  /** Inserts one task inside the caller's transaction. Also used by the CSV import. */
  async insert(tx: NodePgDatabase, userId: string, dto: CreateTaskDto) {
    const project = await requireProject(tx, dto.projectId);
    if (project.archivedAt) throw new ConflictException('Project is archived');
    await this.assertSprint(tx, project.id, dto.sprintId ?? null);
    await this.assertParent(tx, null, project.id, dto.parentId ?? null);
    // Incrementing the counter locks the project row, so concurrent creates cannot get the same number.
    const [{ sequence }] = await tx
      .update(taskProject)
      .set({ lastSequence: sql`${taskProject.lastSequence} + 1` })
      .where(eq(taskProject.id, project.id))
      .returning({ sequence: taskProject.lastSequence });
    const status = dto.status ?? 'todo';
    const [row] = await tx
      .insert(task)
      .values({
        ...this.plainValues(dto),
        ...(resolveAssignment(
          { primaryAssigneeId: null, assigneeIds: [] },
          dto,
        ) ?? {}),
        projectId: project.id,
        title: dto.title,
        taskKey: formatTaskKey(project.code, sequence),
        status,
        position: await this.endOfColumn(tx, project.id, status),
        completedAt: status === TASK_DONE_STATUS ? new Date() : null,
        customFields: await this.customValues(
          tx,
          project.id,
          dto.customFields ?? {},
        ),
      })
      .returning();
    await tx.insert(taskActivity).values({
      taskId: row.id,
      actorUserId: userId,
      action: 'created',
      message: `Created ${row.taskKey}`,
    });
    await this.events.publish(tx, {
      type: TASK_EVENTS.created,
      payload: { taskId: row.id },
      actorId: userId,
    });
    return row;
  }

  update(tenant: TenantContext, id: string, dto: UpdateTaskDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.apply(tx, tenant.userId, id, dto)),
    );
  }

  bulkUpdate(tenant: TenantContext, { ids, ...patch }: BulkUpdateTasksDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        for (const id of unique(ids))
          await this.apply(tx, tenant.userId, id, patch);
        return { updated: unique(ids).length };
      }),
    );
  }

  /** Reorders a card on the board, optionally changing its column. */
  move(tenant: TenantContext, id: string, dto: MoveTaskDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const neighbours = [dto.afterId, dto.beforeId].filter(
          (value): value is string => !!value,
        );
        const rows = neighbours.length
          ? await tx
              .select({ id: task.id, position: task.position })
              .from(task)
              .where(inArray(task.id, neighbours))
          : [];
        const at = (key?: string) =>
          rows.find((row) => row.id === key)?.position;
        const row = await this.apply(tx, tenant.userId, id, {
          status: dto.status,
        });
        if (!neighbours.length) return row;
        const [moved] = await tx
          .update(task)
          .set({ position: positionBetween(at(dto.afterId), at(dto.beforeId)) })
          .where(eq(task.id, id))
          .returning();
        return moved;
      }),
    );
  }

  async remove(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(task).where(eq(task.id, id)).returning({ id: task.id }),
    );
    assertFound(row, 'Task');
    return { ok: true };
  }

  async bulkRemove(tenant: TenantContext, ids: string[]) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(task).where(inArray(task.id, ids)).returning({ id: task.id }),
    );
    return { deleted: rows.length };
  }

  private async apply(
    tx: NodePgDatabase,
    userId: string,
    id: string,
    dto: UpdateTaskDto,
  ): Promise<TaskRow> {
    const before = await requireTask(tx, id);
    const projectId = dto.projectId ?? before.projectId;
    const moved = projectId !== before.projectId;
    if (moved) await requireProject(tx, projectId);
    // Sprints and parents belong to one project, so a move drops them unless the request names new ones.
    const sprintId =
      dto.sprintId !== undefined ? dto.sprintId : moved ? null : undefined;
    const parentId =
      dto.parentId !== undefined ? dto.parentId : moved ? null : undefined;
    if (sprintId) await this.assertSprint(tx, projectId, sprintId);
    if (parentId) await this.assertParent(tx, id, projectId, parentId);

    const values: TaskValues = {
      ...this.plainValues(dto),
      ...(resolveAssignment(before, dto) ?? {}),
      projectId,
      sprintId,
      parentId,
    };
    if (dto.status && dto.status !== before.status) {
      values.completedAt = dto.status === TASK_DONE_STATUS ? new Date() : null;
      values.position = await this.endOfColumn(tx, projectId, dto.status);
    }
    if (dto.dueDate !== undefined) values.remindedAt = null;
    if (dto.customFields !== undefined || moved)
      values.customFields = await this.customValues(
        tx,
        projectId,
        dto.customFields ?? before.customFields,
        moved ? {} : before.customFields,
      );

    const [row] = await tx
      .update(task)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(task.id, id))
      .returning();
    const change = describeChanges(before, row);
    if (!change.fields.length) return row;
    await tx.insert(taskActivity).values({
      taskId: id,
      actorUserId: userId,
      action: 'updated',
      message: change.message,
      metadata: {
        fields: change.fields,
        beforeStatus: before.status,
        afterStatus: row.status,
      },
    });
    await this.events.publish(tx, {
      type: TASK_EVENTS.updated,
      payload: { taskId: id, fields: change.fields },
      actorId: userId,
    });
    return row;
  }

  private plainValues(dto: UpdateTaskDto): TaskValues {
    return {
      title: dto.title,
      description: dto.description?.trim(),
      type: dto.type,
      status: dto.status,
      priority: dto.priority,
      sprintId: dto.sprintId,
      parentId: dto.parentId,
      storyPoints: dto.storyPoints,
      estimateMinutes: dto.estimateMinutes,
      watcherIds: dto.watcherIds && unique(dto.watcherIds),
      labels:
        dto.labels &&
        unique(dto.labels.map((label) => label.trim()).filter(Boolean)),
      dueDate:
        dto.dueDate === undefined
          ? undefined
          : dto.dueDate
            ? new Date(dto.dueDate)
            : null,
    };
  }

  private async endOfColumn(
    tx: NodePgDatabase,
    projectId: string,
    status: TaskRow['status'],
  ): Promise<number> {
    const [row] = await tx
      .select({ last: max(task.position) })
      .from(task)
      .where(and(eq(task.projectId, projectId), eq(task.status, status)));
    return positionBetween(row?.last ?? undefined, undefined);
  }

  private async customValues(
    tx: NodePgDatabase,
    projectId: string,
    values: Record<string, unknown>,
    before: Record<string, string> = {},
  ) {
    const definitions = await tx
      .select()
      .from(taskCustomField)
      .where(eq(taskCustomField.projectId, projectId));
    try {
      return cleanCustomFields(definitions, values, before);
    } catch (err) {
      if (err instanceof CustomFieldError)
        throw new BadRequestException(err.message);
      throw err;
    }
  }

  private async assertSprint(
    tx: NodePgDatabase,
    projectId: string,
    sprintId: string | null,
  ) {
    if (!sprintId) return;
    const [sprint] = await tx
      .select({ projectId: taskSprint.projectId })
      .from(taskSprint)
      .where(eq(taskSprint.id, sprintId))
      .limit(1);
    if (assertFound(sprint, 'Task sprint').projectId !== projectId)
      throw new ConflictException('Sprint must belong to the task project');
  }

  private async assertParent(
    tx: NodePgDatabase,
    taskId: string | null,
    projectId: string,
    parentId: string | null,
  ) {
    if (!parentId) return;
    const rows = await tx
      .select({ id: task.id, parentId: task.parentId })
      .from(task)
      .where(eq(task.projectId, projectId));
    const parents = new Map(rows.map((row) => [row.id, row.parentId]));
    if (!parents.has(parentId))
      throw new ConflictException('Parent must be a task of the same project');
    const up = (id: string) => {
      const next = parents.get(id);
      return next ? [next] : [];
    };
    if (taskId && reaches(parentId, taskId, up))
      throw new ConflictException('A task cannot be its own ancestor');
  }
}

function startOfToday(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}
