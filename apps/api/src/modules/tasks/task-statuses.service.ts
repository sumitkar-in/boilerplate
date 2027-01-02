import { TaskApprovalsService } from './task-approvals.service';
import { taskApproval } from './entities/task-approval';
import {
  TASK_DEFAULT_STATUSES,
  TASK_STATUS_LIMITS,
} from '@boilerplate/contracts';
import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, count, eq, sql, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { keepsBothEnds, statusKey } from './domain/status-rules';
import type {
  CreateTaskStatusDto,
  UpdateTaskStatusDto,
} from './dto/status.dto';
import { taskRule } from './entities/task-rule';
import { taskStatus, taskStatusHistory } from './entities/task-status';
import { task } from './entities/task';
import { hiddenProjectIds, requireProject } from './task-lookups';

export type TaskStatusRow = typeof taskStatus.$inferSelect;

/** The statuses of one project, in board order. */
export function statusesOf(db: NodePgDatabase, projectId: string) {
  return db
    .select()
    .from(taskStatus)
    .where(eq(taskStatus.projectId, projectId))
    .orderBy(asc(taskStatus.position), asc(taskStatus.name));
}

export async function seedStatuses(db: NodePgDatabase, projectId: string) {
  await db.insert(taskStatus).values(
    TASK_DEFAULT_STATUSES.map((s, position) => ({
      ...s,
      projectId,
      position,
    })),
  );
}

@Injectable()
export class TaskStatusesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly approvals: TaskApprovalsService,
  ) {}

  list(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const hidden = await hiddenProjectIds(db, tenant);
      return hidden.includes(projectId) ? [] : statusesOf(db, projectId);
    });
  }

  create(tenant: TenantContext, dto: CreateTaskStatusDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, dto.projectId, 'manage');
      const all = await statusesOf(db, dto.projectId);
      if (all.length >= TASK_STATUS_LIMITS.perProject)
        throw new ConflictException(
          `A project has at most ${TASK_STATUS_LIMITS.perProject} statuses`,
        );
      const [row] = await db
        .insert(taskStatus)
        .values({
          projectId: dto.projectId,
          name: dto.name,
          category: dto.category,
          key: statusKey(dto.name, new Set(all.map((s) => s.key))),
          position: Math.max(-1, ...all.map((s) => s.position)) + 1,
        })
        .returning();
      return row;
    });
  }

  update(tenant: TenantContext, id: string, dto: UpdateTaskStatusDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const before = await this.require(tx, id);
        await requireProject(tx, tenant, before.projectId, 'manage');
        const all = await statusesOf(tx, before.projectId);
        const category = dto.category ?? before.category;
        this.assertEnds(all.map((s) => (s.id === id ? { category } : s)));
        const keys = new Set(all.map((s) => s.key));
        if (dto.allowedTo?.some((key) => !keys.has(key)))
          throw new ConflictException(
            'A status may only lead to statuses of its own project',
          );
        const [row] = await tx
          .update(taskStatus)
          .set({
            name: dto.name,
            category: dto.category,
            wipLimit: dto.wipLimit,
            allowedTo: dto.allowedTo,
            requirements: dto.requirements,
            requiresApproval: dto.requiresApproval,
            position: before.position,
          })
          .where(eq(taskStatus.id, id))
          .returning();
        if (dto.position !== undefined)
          await this.reorder(tx, row, dto.position);
        // Tasks already there become done, or stop being done, with the status.
        if (category !== before.category) {
          await this.recordAll(tx, tenant, before, row);
          await tx
            .update(task)
            .set({
              completedAt:
                category === 'done'
                  ? sql`coalesce(${task.completedAt}, now())`
                  : null,
            })
            .where(this.inStatus(before));
        }
        return row;
      }),
    );
  }

  /** Removing a status that holds tasks needs a status to move them to. */
  remove(tenant: TenantContext, id: string, moveTo?: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const gone = await this.require(tx, id);
        await requireProject(tx, tenant, gone.projectId, 'manage');
        const rest = (await statusesOf(tx, gone.projectId)).filter(
          (s) => s.id !== id,
        );
        this.assertEnds(rest);
        const [{ total }] = await tx
          .select({ total: count() })
          .from(task)
          .where(this.inStatus(gone));
        if (total) {
          const target = rest.find((s) => s.key === moveTo);
          if (!target)
            throw new ConflictException(
              `${total} task(s) are in this status; say which status to move them to`,
            );
          if (target.requiresApproval)
            throw new ConflictException(
              `"${target.name}" needs approval, so tasks cannot be moved there this way`,
            );
          await this.recordAll(tx, tenant, gone, target);
          await tx
            .update(task)
            .set({
              status: target.key,
              completedAt:
                target.category === 'done'
                  ? sql`coalesce(${task.completedAt}, now())`
                  : null,
              updatedAt: sql`now()`,
            })
            .where(this.inStatus(gone));
        }
        // Anything waiting to leave or enter the status has nowhere to go.
        const waiting = await tx
          .select({ taskId: taskApproval.taskId })
          .from(taskApproval)
          .innerJoin(task, eq(task.id, taskApproval.taskId))
          .where(
            and(
              eq(task.projectId, gone.projectId),
              eq(taskApproval.state, 'pending'),
              or(
                eq(taskApproval.toStatus, gone.key),
                eq(taskApproval.fromStatus, gone.key),
              ),
            ),
          );
        await this.approvals.withdraw(
          tx,
          tenant,
          waiting.map((w) => w.taskId),
        );
        await tx.delete(taskStatus).where(eq(taskStatus.id, id));
        // Nothing may still point at the status that went.
        await tx
          .update(taskStatus)
          .set({ allowedTo: sql`${taskStatus.allowedTo} - ${gone.key}::text` })
          .where(
            and(
              eq(taskStatus.projectId, gone.projectId),
              sql`${taskStatus.allowedTo} is not null`,
            ),
          );
        // A rule that names it could only wait for ever or be refused.
        const rulesOff = await tx
          .update(taskRule)
          .set({ enabled: false })
          .where(
            and(
              eq(taskRule.projectId, gone.projectId),
              eq(taskRule.enabled, true),
              or(
                eq(taskRule.triggerStatus, gone.key),
                sql`${taskRule.actions} @> ${JSON.stringify([{ status: gone.key }])}::jsonb`,
              ),
            ),
          )
          .returning({ id: taskRule.id });
        return { ok: true, moved: total, rulesOff: rulesOff.length };
      }),
    );
  }

  /** Writes into the history of every task in `from` that it now stands in `to`; the reports read only that. */
  private recordAll(
    tx: NodePgDatabase,
    tenant: TenantContext,
    from: TaskStatusRow,
    to: TaskStatusRow,
  ) {
    return tx.insert(taskStatusHistory).select(
      tx
        .select({
          id: sql<string>`gen_random_uuid()`.as('id'),
          taskId: task.id,
          projectId: task.projectId,
          fromStatus: task.status,
          toStatus: sql<string>`${to.key}`.as('to_status'),
          toCategory: sql<TaskStatusRow['category']>`${to.category}`.as(
            'to_category',
          ),
          changedBy: sql<string>`${tenant.userId}::uuid`.as('changed_by'),
          changedAt: sql<Date>`now()`.as('changed_at'),
        })
        .from(task)
        .where(this.inStatus(from)),
    );
  }

  private inStatus(status: TaskStatusRow) {
    return and(
      eq(task.projectId, status.projectId),
      eq(task.status, status.key),
    );
  }

  private assertEnds(statuses: Array<Pick<TaskStatusRow, 'category'>>) {
    if (!keepsBothEnds(statuses))
      throw new ConflictException(
        'A project needs at least one "to do" status and one "done" status',
      );
  }

  private async reorder(tx: NodePgDatabase, moved: TaskStatusRow, to: number) {
    const others = (await statusesOf(tx, moved.projectId)).filter(
      (s) => s.id !== moved.id,
    );
    others.splice(Math.min(to, others.length), 0, moved);
    for (const [position, s] of others.entries())
      await tx
        .update(taskStatus)
        .set({ position })
        .where(eq(taskStatus.id, s.id));
  }

  private async require(tx: NodePgDatabase, id: string) {
    const [row] = await tx
      .select()
      .from(taskStatus)
      .where(eq(taskStatus.id, id))
      .for('update');
    return assertFound(row, 'Task status');
  }
}
