import { taskToday } from './task-today';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { queryConditions } from './task-query.conditions';
import {
  TASK_EVENTS,
  TASK_LIMITS,
  type TaskType,
  TASK_GROUPING_FIELDS,
  TASK_GROUPING_KINDS,
  TASK_PRIORITIES,
  TASK_TYPES,
} from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  and,
  count,
  eq,
  inArray,
  isNull,
  lt,
  max,
  ne,
  asc,
  isNotNull,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { resolveAssignment, unique } from './domain/assignees';
import {
  cleanCustomFields,
  CustomFieldError,
} from './domain/custom-field-values';
import {
  datesInOrder,
  describeChanges,
  formatTaskKey,
  positionBetween,
  reaches,
} from './domain/task-rules';
import { canMove, missingFor, type Candidate } from './domain/status-rules';
import type { CreateTaskDto } from './dto/create-task.dto';
import type { QueryTasksDto } from './dto/query-tasks.dto';
import type {
  BulkUpdateTasksDto,
  MoveTaskDto,
  UpdateTaskDto,
} from './dto/task-actions.dto';
import { taskActivity } from './entities/task-activity';
import { taskAttachment, taskLink } from './entities/task-collab';
import { taskStatus, taskStatusHistory } from './entities/task-status';
import { taskCustomField } from './entities/task-custom-field';
import { taskProject } from './entities/task-project';
import { taskSprint } from './entities/task-sprint';
import { task } from './entities/task';
import type { Caller } from './domain/access';
import type { TaskContent } from './domain/template';
import { mayHold } from './domain/hierarchy';
import { taskProjectLink } from './entities/task-project-link';
import { inheritRestriction, spreadRestriction } from './task-restrictions';
import { visibleTasks } from './task-visibility';
import { taskGrouping } from './entities/task-grouping';
import { taskChecklistItem } from './entities/task-checklist-item';
import { requireMayPublish, requireProject, requireTask } from './task-lookups';
import { TaskPeopleService } from './task-people.service';
import { TaskApprovalsService } from './task-approvals.service';
import { statusesOf, type TaskStatusRow } from './task-statuses.service';

type TaskRow = typeof task.$inferSelect;
type TaskValues = Partial<
  Omit<typeof task.$inferInsert, 'completedAt'> & {
    completedAt: Date | SQL | null;
  }
>;

const rankIn = (
  order: readonly string[],
  column: typeof task.priority | typeof task.type,
): SQL =>
  sql`array_position(array[${sql.join(
    order.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[], ${column}::text)`;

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
    backlogRank: task.backlogRank,
    dueDate: task.dueDate,
    primaryAssigneeId: task.primaryAssigneeId,
    sectionId: task.sectionId,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  },
  searchFields: ['taskKey', 'title', 'description'],
  customFieldsColumn: task.customFields,
  defaultSort: { field: 'updatedAt', direction: 'desc' },
  sortFields: {
    priority: rankIn(TASK_PRIORITIES, task.priority),
    type: rankIn(TASK_TYPES, task.type),
    // Where its column stands on the project's board.
    status: sql`(select ${taskStatus.position} from ${taskStatus} where ${taskStatus.projectId} = ${task.projectId} and ${taskStatus.key} = ${task.status})`,
  },
  tieBreaker: task.id,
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
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly events: EventsService,
    private readonly people: TaskPeopleService,
    private readonly approvals: TaskApprovalsService,
    private readonly storage: StorageService,
  ) {}

  findAll(tenant: TenantContext, query: QueryTasksDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const extra = await this.conditions(db, tenant, query);
      return listAndCount(db, task, query, listConfig, extra);
    });
  }

  async conditions(
    db: NodePgDatabase,
    tenant: Caller & { tenantId: string },
    query: Partial<QueryTasksDto>,
  ): Promise<SQL[]> {
    const extra: SQL[] = [];
    const visible = visibleTasks(tenant);
    if (visible) extra.push(visible);
    // Archived work stays out of every list unless it is asked for.
    extra.push(
      query.archived ? isNotNull(task.archivedAt) : isNull(task.archivedAt),
    );
    if (query.projectId) extra.push(eq(task.projectId, query.projectId));
    if (query.backlog) extra.push(isNull(task.sprintId));
    if (query.sprintId) extra.push(eq(task.sprintId, query.sprintId));
    for (const field of Object.values(TASK_GROUPING_FIELDS)) {
      const id = query[field];
      if (id) extra.push(eq(task[field], id));
    }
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
      extra.push(
        lt(task.dueDate, await taskToday(this.clock, tenant)),
        isNull(task.completedAt),
      );
    if (query.q)
      extra.push(
        ...queryConditions(
          query.q,
          await this.people.employeeIdFor(db, tenant.userId),
          await taskToday(this.clock, tenant),
        ),
      );
    return extra;
  }

  create(tenant: TenantContext, dto: CreateTaskDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction((tx) => this.insert(tx, tenant, dto)),
    );
  }

  /** Inserts one task inside the caller's transaction. The CSV import names the id, so a row is never made twice. */
  async insert(
    tx: NodePgDatabase,
    caller: Caller,
    dto: CreateTaskDto,
    id?: string,
  ) {
    const { userId } = caller;
    const project = await requireProject(tx, caller, dto.projectId, 'edit');
    if (project.archivedAt) throw new ConflictException('Project is archived');
    await this.assertSprint(tx, project.id, dto.sprintId ?? null);
    if (dto.parentId) await requireTask(tx, caller, dto.parentId);
    await this.assertGroupings(tx, project.id, dto);
    await this.assertParent(
      tx,
      null,
      project.id,
      dto.parentId ?? null,
      dto.type ?? 'task',
    );
    // Incrementing the counter locks the project row, so concurrent creates cannot get the same number.
    const [{ sequence }] = await tx
      .update(taskProject)
      .set({ lastSequence: sql`${taskProject.lastSequence} + 1` })
      .where(eq(taskProject.id, project.id))
      .returning({ sequence: taskProject.lastSequence });
    const statuses = await statusesOf(tx, project.id);
    this.assertDates(
      dto.startDate ? new Date(dto.startDate) : null,
      dto.dueDate ? new Date(dto.dueDate) : null,
    );
    const status = dto.status
      ? this.statusNamed(statuses, dto.status)
      : (statuses.find((s) => s.key === 'todo') ??
        statuses.find((s) => s.category === 'todo') ??
        statuses[0]);
    const assigned = resolveAssignment(
      { primaryAssigneeId: null, assigneeIds: [] },
      dto,
    );
    if (status.requiresApproval)
      throw new ConflictException(
        `"${status.name}" needs approval, so a task cannot be created there`,
      );
    await this.assertEntry(tx, status, project.id, null, {
      assigneeIds: assigned?.assigneeIds ?? [],
      dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      description: dto.description ?? '',
      storyPoints: dto.storyPoints ?? null,
      estimateMinutes: dto.estimateMinutes ?? null,
    });
    const [row] = await tx
      .insert(task)
      .values({
        ...this.plainValues(dto),
        ...assigned,
        id,
        projectId: project.id,
        createdBy: userId,
        title: dto.title,
        // Whoever raises a task reports it, unless someone else is named.
        reporterId:
          dto.reporterId !== undefined
            ? dto.reporterId
            : await this.people.employeeIdFor(tx, userId),
        taskKey: formatTaskKey(project.code, sequence),
        status: status.key,
        position: await this.endOfColumn(tx, project.id, status.key),
        completedAt: status.category === 'done' ? sql`now()` : null,
        customFields: await this.customValues(
          tx,
          project.id,
          dto.customFields ?? {},
        ),
      })
      .returning();
    // A subtask of restricted work is restricted to the same people.
    if (row.parentId) await inheritRestriction(tx, row.parentId, row.id);
    await this.recordStatus(tx, userId, row, status, null);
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
      db.transaction((tx) => this.apply(tx, tenant, id, dto)),
    );
  }

  bulkUpdate(tenant: TenantContext, { ids, ...patch }: BulkUpdateTasksDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        let waiting = 0;
        for (const id of unique(ids))
          if ((await this.apply(tx, tenant, id, patch)).pendingApproval)
            waiting++;
        return { updated: unique(ids).length - waiting, waiting };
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
        const row = await this.apply(tx, tenant, id, {
          status: dto.status,
        });
        // A card waiting for approval has not arrived, so it keeps its place.
        if (!neighbours.length || row.pendingApproval) return row;
        const position = await this.placeBetween(tx, row, neighbours, dto);
        // Neither neighbour is in the column any more, so the card stays where its arrival put it.
        if (position === null) return row;
        const [moved] = await tx
          .update(task)
          .set({ position })
          .where(eq(task.id, id))
          .returning();
        return moved;
      }),
    );
  }

  /** A position between two cards of the row's own column, spacing the column out when the gap is used up. */
  private async placeBetween(
    tx: NodePgDatabase,
    row: TaskRow,
    neighbours: string[],
    dto: MoveTaskDto,
  ): Promise<number | null> {
    const column = and(
      eq(task.projectId, row.projectId),
      eq(task.status, row.status),
    );
    // One placing at a time per project, so two drops cannot take the same gap.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`task-position:${row.projectId}`}))`,
    );
    const read = async () => {
      const rows = await tx
        .select({ id: task.id, position: task.position })
        .from(task)
        .where(and(column, inArray(task.id, neighbours), ne(task.id, row.id)));
      const at = (key?: string) => rows.find((r) => r.id === key)?.position;
      return [at(dto.afterId), at(dto.beforeId)] as const;
    };
    let [above, below] = await read();
    if (above === undefined && below === undefined) return null;
    let next = positionBetween(above, below);
    if (next === above || next === below) {
      await tx.execute(sql`
        with ordered as (
          select id, row_number() over (order by position, id) as n
          from ${task} where ${column}
        )
        update ${task} set position = ordered.n from ordered where ${task.id} = ordered.id
      `);
      [above, below] = await read();
      next = positionBetween(above, below);
    }
    return next;
  }

  async remove(tenant: TenantContext, id: string) {
    const files = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, id, 'edit');
      return db.transaction(async (tx) => {
        await this.approvals.withdraw(tx, tenant, [id]);
        const keys = await this.fileKeys(tx, [id]);
        await tx.delete(task).where(eq(task.id, id));
        return keys;
      });
    });
    await this.discardFiles(files);
    return { ok: true };
  }

  async bulkRemove(tenant: TenantContext, ids: string[]) {
    const { deleted, files } = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const mine = await tx
          .select({ id: task.id, projectId: task.projectId })
          .from(task)
          .where(and(inArray(task.id, ids), visibleTasks(tenant)));
        for (const projectId of unique(mine.map((t) => t.projectId)))
          await requireProject(tx, tenant, projectId, 'edit');
        const gone = mine.map((t) => t.id);
        await this.approvals.withdraw(tx, tenant, gone);
        const keys = await this.fileKeys(tx, gone);
        if (gone.length) await tx.delete(task).where(inArray(task.id, gone));
        return { deleted: gone.length, files: keys };
      }),
    );
    await this.discardFiles(files);
    return { deleted };
  }

  /** Deleting a task takes the only record of its files along, so their keys are read first. */
  private async fileKeys(tx: NodePgDatabase, taskIds: string[]) {
    if (!taskIds.length) return [];
    const rows = await tx
      .select({ key: taskAttachment.storageKey })
      .from(taskAttachment)
      .where(inArray(taskAttachment.taskId, taskIds));
    return rows.map((r) => r.key);
  }

  /** After the commit: the tasks are gone, so a file that will not go is logged, not an error for the user. */
  private async discardFiles(keys: string[]) {
    for (const key of keys)
      try {
        await this.storage.deleteFile(key);
      } catch (err) {
        this.logger.error(
          `Could not delete stored file ${key}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      }
  }

  /** A new task with the same content and an unticked checklist, at the start of the workflow. */
  clone(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const source = await requireTask(tx, tenant, id, 'edit');
        const copy = await this.insert(tx, tenant, {
          projectId: source.projectId,
          title: `${source.title} (copy)`.slice(0, TASK_LIMITS.titleLength),
          description: source.description,
          type: source.type,
          priority: source.priority,
          parentId: source.parentId,
          sectionId: source.sectionId,
          componentId: source.componentId,
          categoryId: source.categoryId,
          milestoneId: source.milestoneId,
          releaseId: source.releaseId,
          labels: source.labels,
          storyPoints: source.storyPoints,
          estimateMinutes: source.estimateMinutes,
          primaryAssigneeId: source.primaryAssigneeId,
          assigneeIds: source.assigneeIds,
          watcherIds: source.watcherIds,
          startDate: source.startDate?.toISOString(),
          dueDate: source.dueDate?.toISOString(),
          customFields: source.customFields,
        });
        const items = await tx
          .select({ title: taskChecklistItem.title })
          .from(taskChecklistItem)
          .where(eq(taskChecklistItem.taskId, id))
          .orderBy(asc(taskChecklistItem.createdAt));
        // One at a time, so that their order survives.
        for (const item of items)
          await tx
            .insert(taskChecklistItem)
            .values({ taskId: copy.id, title: item.title });
        await inheritRestriction(tx, id, copy.id);
        return copy;
      }),
    );
  }

  /** A new task from remembered content, inside the caller's transaction. */
  async insertFrom(
    tx: NodePgDatabase,
    caller: Caller,
    projectId: string,
    content: TaskContent,
    dueDate?: string,
  ) {
    const { checklist, ...fields } = content;
    const row = await this.insert(tx, caller, {
      ...fields,
      projectId,
      dueDate,
    });
    // One at a time, so that their order survives.
    for (const title of checklist)
      await tx.insert(taskChecklistItem).values({ taskId: row.id, title });
    return row;
  }

  setArchived(tenant: TenantContext, id: string, archived: boolean) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const before = await requireTask(tx, tenant, id, 'edit');
        if (!!before.archivedAt === archived) return before;
        // Coming back takes a place in its column again.
        if (!archived) {
          const statuses = await statusesOf(tx, before.projectId);
          await this.assertEntry(
            tx,
            this.statusNamed(statuses, before.status),
            before.projectId,
            id,
            before,
          );
        }
        if (archived) await this.approvals.withdraw(tx, tenant, [id]);
        const [row] = await tx
          .update(task)
          .set({
            archivedAt: archived ? sql`now()` : null,
            updatedAt: sql`now()`,
          })
          .where(eq(task.id, id))
          .returning();
        await tx.insert(taskActivity).values({
          taskId: id,
          actorUserId: tenant.userId,
          action: archived ? 'archived' : 'restored',
          message: archived ? 'Archived' : 'Restored',
        });
        return row;
      }),
    );
  }

  /** The move an approver has allowed, made as the person who asked. */
  applyApproved(
    tx: NodePgDatabase,
    caller: TenantContext,
    id: string,
    status: string,
  ) {
    return this.apply(tx, caller, id, { status }, true);
  }

  /** A rule's change: an ordinary edit by its owner that remembers which rules led to it. */
  applyRuled(
    tx: NodePgDatabase,
    caller: TenantContext,
    id: string,
    dto: UpdateTaskDto,
    ruleChain: string[],
  ) {
    return this.apply(tx, caller, id, dto, false, ruleChain);
  }

  private async apply(
    tx: NodePgDatabase,
    caller: TenantContext,
    id: string,
    dto: UpdateTaskDto,
    approved = false,
    ruleChain: string[] = [],
  ): Promise<TaskRow & { pendingApproval?: string }> {
    const { userId } = caller;
    // Two edits at once take turns, so the second builds on the first and not on what it replaced.
    await tx
      .select({ id: task.id })
      .from(task)
      .where(eq(task.id, id))
      .for('update');
    const before = await requireTask(tx, caller, id, 'edit');
    const projectId = dto.projectId ?? before.projectId;
    const moved = projectId !== before.projectId;
    const target = moved
      ? await requireProject(tx, caller, projectId, 'edit')
      : null;
    if (target) {
      await requireMayPublish(tx, caller, before.projectId);
      if (target.archivedAt) throw new ConflictException('Project is archived');
    }
    // Sprints and parents belong to one project, so a move drops them unless the request names new ones.
    const sprintId =
      dto.sprintId !== undefined ? dto.sprintId : moved ? null : undefined;
    const parentId =
      dto.parentId !== undefined ? dto.parentId : moved ? null : undefined;
    // A finished task saved with its own closed sprint is not being put there.
    if (sprintId && sprintId !== before.sprintId)
      await this.assertSprint(tx, projectId, sprintId);
    const type = dto.type ?? before.type;
    const keptParent = parentId === undefined ? before.parentId : parentId;
    await this.assertGroupings(tx, projectId, dto);
    if (parentId) await requireTask(tx, caller, parentId);
    if (parentId || (dto.type && keptParent))
      await this.assertParent(tx, id, projectId, keptParent, type);
    if (dto.type) await this.assertChildren(tx, id, type);

    // Children cannot follow to another project, so they stand on their own where they are.
    if (moved)
      await tx
        .update(task)
        .set({ parentId: null, updatedAt: sql`now()` })
        .where(eq(task.parentId, id));
    // Its new home need not also show it, and a private one shows it nowhere else.
    if (target)
      await tx
        .delete(taskProjectLink)
        .where(
          and(
            eq(taskProjectLink.taskId, id),
            target.visibility === 'private'
              ? undefined
              : eq(taskProjectLink.projectId, projectId),
          ),
        );
    const values: TaskValues = {
      ...this.plainValues(dto),
      ...(resolveAssignment(before, dto) ?? {}),
      projectId,
      sprintId,
      parentId,
    };
    // Groups belong to one project, so a move leaves them behind.
    if (moved)
      for (const field of Object.values(TASK_GROUPING_FIELDS))
        values[field] = dto[field] ?? null;
    this.assertDates(
      values.startDate === undefined ? before.startDate : values.startDate,
      values.dueDate === undefined ? before.dueDate : values.dueDate,
    );
    let entered: TaskStatusRow | undefined;
    let waiting: TaskStatusRow | undefined;
    if ((dto.status && dto.status !== before.status) || moved) {
      const statuses = await statusesOf(tx, projectId);
      entered = await this.target(tx, statuses, before, projectId, dto.status);
      if (!moved) {
        const from = statuses.find((s) => s.key === before.status);
        if (from && !canMove(from, entered.key))
          throw new ConflictException(
            `A task cannot go from "${from.name}" to "${entered.name}"`,
          );
      }
      const candidate = {
        assigneeIds: values.assigneeIds ?? before.assigneeIds,
        dueDate: values.dueDate === undefined ? before.dueDate : values.dueDate,
        description: values.description ?? before.description,
        storyPoints:
          values.storyPoints === undefined
            ? before.storyPoints
            : values.storyPoints,
        estimateMinutes:
          values.estimateMinutes === undefined
            ? before.estimateMinutes
            : values.estimateMinutes,
      };
      const gated =
        entered.requiresApproval &&
        (entered.key !== before.status || moved) &&
        !approved;
      if (gated && moved)
        throw new ConflictException(
          `"${entered.name}" needs approval, so a task cannot arrive there from another project`,
        );
      // Room in the column is checked when the move is made, not while it waits.
      await this.assertEntry(
        tx,
        gated ? { ...entered, wipLimit: null } : entered,
        projectId,
        id,
        candidate,
      );
      if (gated) {
        waiting = entered;
        entered = undefined;
        delete values.status;
      } else {
        values.status = entered.key;
        values.completedAt =
          entered.category === 'done'
            ? (before.completedAt ?? sql`now()`)
            : null;
        values.position = await this.endOfColumn(tx, projectId, entered.key);
      }
    }
    if (dto.dueDate !== undefined) values.remindedAt = null;
    if (dto.customFields !== undefined || moved)
      values.customFields = await this.customValues(
        tx,
        projectId,
        // Only the fields named change; an empty value clears one.
        { ...before.customFields, ...dto.customFields },
        moved ? {} : before.customFields,
      );

    const [row] = await tx
      .update(task)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(task.id, id))
      .returning();
    // Work placed under a restricted task is restricted to the same people.
    if (row.parentId && row.parentId !== before.parentId)
      await spreadRestriction(tx, row.parentId, id);
    if (entered && (row.status !== before.status || moved))
      await this.recordStatus(tx, userId, row, entered, before.status);
    if (waiting) await this.approvals.request(tx, caller, row, waiting);
    else if (entered) await this.approvals.withdraw(tx, caller, [id]);
    const result = waiting ? { ...row, pendingApproval: waiting.key } : row;
    const change = describeChanges(before, row);
    if (!change.fields.length) return result;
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
      payload: {
        taskId: id,
        fields: change.fields,
        // Both ends, so two quick moves are not both read as the latest one.
        ...(row.status !== before.status && {
          fromStatus: before.status,
          toStatus: row.status,
        }),
        ruleChain,
      },
      actorId: userId,
    });
    return result;
  }

  private assertDates(
    start: Date | null | undefined,
    due: Date | null | undefined,
  ) {
    if (!datesInOrder(start ?? null, due ?? null))
      throw new BadRequestException('A task cannot start after it is due');
  }

  private statusNamed(statuses: TaskStatusRow[], key: string) {
    const found = statuses.find((s) => s.key === key);
    if (!found)
      throw new BadRequestException(`The project has no status "${key}"`);
    return found;
  }

  /** The status asked for; a task moved to another project keeps its own, or the nearest the project has. */
  private async target(
    tx: NodePgDatabase,
    statuses: TaskStatusRow[],
    before: TaskRow,
    projectId: string,
    asked?: string,
  ): Promise<TaskStatusRow> {
    if (asked) return this.statusNamed(statuses, asked);
    const same = statuses.find((s) => s.key === before.status);
    if (same) return same;
    const [old] = await tx
      .select({ category: taskStatus.category })
      .from(taskStatus)
      .where(
        and(
          eq(taskStatus.projectId, before.projectId),
          eq(taskStatus.key, before.status),
        ),
      );
    return statuses.find((s) => s.category === old?.category) ?? statuses[0];
  }

  /** Refuses a task that lacks what the status asks for, or that would pass its work-in-progress limit. */
  private async assertEntry(
    tx: NodePgDatabase,
    status: TaskStatusRow,
    projectId: string,
    taskId: string | null,
    candidate: Candidate,
  ) {
    let blockers = 0;
    if (taskId && status.requirements.includes('blockersDone')) {
      const [row] = await tx
        .select({ open: count() })
        .from(taskLink)
        .innerJoin(task, eq(task.id, taskLink.sourceTaskId))
        .where(
          and(
            eq(taskLink.targetTaskId, taskId),
            eq(taskLink.type, 'blocks'),
            isNull(task.completedAt),
            // Abandoned work holds nothing up.
            isNull(task.archivedAt),
          ),
        );
      blockers = row.open;
    }
    const missing = missingFor(status.requirements, candidate, blockers);
    if (missing.length)
      throw new ConflictException(
        `"${status.name}" needs: ${missing.join(', ')}`,
      );
    if (status.wipLimit === null) return;
    // Two entries at once must not both take the last place.
    await tx
      .select({ id: taskStatus.id })
      .from(taskStatus)
      .where(eq(taskStatus.id, status.id))
      .for('update');
    const [{ total }] = await tx
      .select({ total: count() })
      .from(task)
      .where(
        and(
          eq(task.projectId, projectId),
          eq(task.status, status.key),
          isNull(task.archivedAt),
          taskId ? ne(task.id, taskId) : undefined,
        ),
      );
    if (total >= status.wipLimit)
      throw new ConflictException(
        `"${status.name}" is at its limit of ${status.wipLimit}`,
      );
  }

  private async recordStatus(
    tx: NodePgDatabase,
    userId: string,
    row: TaskRow,
    status: TaskStatusRow,
    from: string | null,
  ) {
    await tx.insert(taskStatusHistory).values({
      taskId: row.id,
      projectId: row.projectId,
      fromStatus: from,
      toStatus: status.key,
      toCategory: status.category,
      changedBy: userId,
    });
  }

  private plainValues(dto: UpdateTaskDto): TaskValues {
    return {
      title: dto.title,
      description: dto.description?.trim(),
      type: dto.type,
      status: dto.status,
      priority: dto.priority,
      sprintId: dto.sprintId,
      sectionId: dto.sectionId,
      componentId: dto.componentId,
      categoryId: dto.categoryId,
      milestoneId: dto.milestoneId,
      releaseId: dto.releaseId,
      parentId: dto.parentId,
      storyPoints: dto.storyPoints,
      estimateMinutes: dto.estimateMinutes,
      watcherIds: dto.watcherIds && unique(dto.watcherIds),
      labels:
        dto.labels &&
        unique(dto.labels.map((label) => label.trim()).filter(Boolean)),
      reporterId: dto.reporterId,
      startDate:
        dto.startDate === undefined
          ? undefined
          : dto.startDate
            ? new Date(dto.startDate)
            : null,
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
      .select({ projectId: taskSprint.projectId, status: taskSprint.status })
      .from(taskSprint)
      .where(eq(taskSprint.id, sprintId))
      .limit(1);
    if (assertFound(sprint, 'Task sprint').projectId !== projectId)
      throw new ConflictException('Sprint must belong to the task project');
    if (sprint.status === 'closed')
      throw new ConflictException('Sprint is closed');
  }

  private async assertGroupings(
    tx: NodePgDatabase,
    projectId: string,
    dto: UpdateTaskDto,
  ) {
    for (const kind of TASK_GROUPING_KINDS) {
      const id = dto[TASK_GROUPING_FIELDS[kind]];
      if (!id) continue;
      const [found] = await tx
        .select({ id: taskGrouping.id })
        .from(taskGrouping)
        .where(
          and(
            eq(taskGrouping.id, id),
            eq(taskGrouping.projectId, projectId),
            eq(taskGrouping.kind, kind),
          ),
        );
      if (!found)
        throw new ConflictException(`That ${kind} is not in this project`);
    }
  }

  private async assertParent(
    tx: NodePgDatabase,
    taskId: string | null,
    projectId: string,
    parentId: string | null,
    type: TaskType,
  ) {
    if (!parentId) return;
    const rows = await tx
      .select({ id: task.id, parentId: task.parentId, type: task.type })
      .from(task)
      .where(eq(task.projectId, projectId));
    const parents = new Map(rows.map((row) => [row.id, row.parentId]));
    if (!parents.has(parentId))
      throw new ConflictException('Parent must be a task of the same project');
    const parentType = rows.find((row) => row.id === parentId)!.type;
    if (!mayHold(parentType, type))
      throw new ConflictException(`A ${parentType} cannot hold a ${type}`);
    const up = (id: string) => {
      const next = parents.get(id);
      return next ? [next] : [];
    };
    if (taskId && reaches(parentId, taskId, up))
      throw new ConflictException('A task cannot be its own ancestor');
  }

  /** A change of type must not leave children under something that cannot hold them. */
  private async assertChildren(tx: NodePgDatabase, id: string, type: TaskType) {
    const children = await tx
      .select({ type: task.type })
      .from(task)
      .where(eq(task.parentId, id));
    const misfit = children.find((child) => !mayHold(type, child.type));
    if (misfit)
      throw new ConflictException(`A ${type} cannot hold a ${misfit.type}`);
  }
}
