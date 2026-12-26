import { taskToday } from './task-today';
import { TenantClock } from '../../core/tenants/tenant-clock';
import {
  TASK_REPORT_DAYS,
  type TaskProjectReport,
} from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { employee } from '../employees/entities/employee';
import { durations, flow, type FlowTask } from './domain/reports';
import { task } from './entities/task';
import { taskSprint } from './entities/task-sprint';
import { taskStatusHistory } from './entities/task-status';
import { requireProject } from './task-lookups';
import { visibleTasks } from './task-visibility';

type Row = typeof task.$inferSelect;
const DAY = 86_400_000;

/** One project's figures, counting only the tasks the reader may open. */
@Injectable()
export class TaskReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
  ) {}

  async project(
    tenant: TenantContext,
    projectId: string,
    days: number = TASK_REPORT_DAYS.default,
  ): Promise<TaskProjectReport> {
    const today = await taskToday(this.clock, tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      const rows = await db
        .select()
        .from(task)
        .where(
          and(
            eq(task.projectId, projectId),
            isNull(task.archivedAt),
            visibleTasks(tenant),
          ),
        );
      const tracked = await this.withHistory(db, rows);
      const now = new Date();
      const overdue = (row: Row) =>
        !row.completedAt && !!row.dueDate && row.dueDate < today;
      return {
        flow: flow(tracked, days, now),
        ...durations(tracked, new Date(now.getTime() - days * DAY)),
        progress: {
          total: rows.length,
          done: rows.filter((r) => r.completedAt).length,
          overdue: rows.filter(overdue).length,
        },
        workload: await this.workload(db, rows, overdue),
        velocity: await this.velocity(db, projectId, rows),
      };
    });
  }

  private async withHistory(
    db: NodePgDatabase,
    rows: Row[],
  ): Promise<FlowTask[]> {
    const changes = rows.length
      ? await db
          .select()
          .from(taskStatusHistory)
          .where(
            inArray(
              taskStatusHistory.taskId,
              rows.map((r) => r.id),
            ),
          )
          .orderBy(asc(taskStatusHistory.changedAt))
      : [];
    const byTask = new Map<string, FlowTask['history']>();
    for (const c of changes) {
      const list = byTask.get(c.taskId) ?? [];
      list.push({ at: c.changedAt, category: c.toCategory });
      byTask.set(c.taskId, list);
    }
    return rows.map((r) => ({
      createdAt: r.createdAt,
      completedAt: r.completedAt,
      history: byTask.get(r.id) ?? [],
    }));
  }

  /** Open work by person. A shared task counts for each of them. */
  private async workload(
    db: NodePgDatabase,
    rows: Row[],
    overdue: (row: Row) => boolean,
  ) {
    const load = new Map<
      string | null,
      TaskProjectReport['workload'][number]
    >();
    for (const row of rows.filter((r) => !r.completedAt))
      for (const id of row.assigneeIds.length ? row.assigneeIds : [null]) {
        const entry = load.get(id) ?? {
          employeeId: id,
          name: null,
          open: 0,
          overdue: 0,
          estimateMinutes: 0,
        };
        entry.open += 1;
        entry.overdue += overdue(row) ? 1 : 0;
        entry.estimateMinutes += row.estimateMinutes ?? 0;
        load.set(id, entry);
      }
    const ids = [...load.keys()].filter((id): id is string => !!id);
    if (ids.length)
      for (const person of await db
        .select({ id: employee.id, name: employee.name })
        .from(employee)
        .where(inArray(employee.id, ids)))
        load.get(person.id)!.name = person.name;
    return [...load.values()].sort((a, b) => b.open - a.open);
  }

  private async velocity(db: NodePgDatabase, projectId: string, rows: Row[]) {
    const sprints = await db
      .select()
      .from(taskSprint)
      .where(
        and(
          eq(taskSprint.projectId, projectId),
          eq(taskSprint.status, 'closed'),
        ),
      )
      .orderBy(asc(taskSprint.endDate));
    return sprints.map((sprint) => {
      const done = rows.filter(
        (r) => r.sprintId === sprint.id && r.completedAt,
      );
      return {
        sprint: sprint.name,
        points: done.reduce((sum, r) => sum + (r.storyPoints ?? 0), 0),
        tasks: done.length,
      };
    });
  }
}
