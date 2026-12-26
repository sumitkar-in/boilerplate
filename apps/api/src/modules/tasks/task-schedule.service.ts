import { goalPercent } from './domain/key-results';
import { taskKeyResult } from './entities/task-key-result';
import { TASK_SCHEDULE_LIMIT } from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { ScheduleQueryDto } from './dto/schedule.dto';
import { task } from './entities/task';
import { taskLink } from './entities/task-collab';
import { taskProject } from './entities/task-project';
import { visibleTasks } from './task-visibility';

/** Dated work, for the calendar, timeline, Gantt chart and roadmap. */
@Injectable()
export class TaskScheduleService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** Tasks whose start-to-due span touches the range, with what blocks each. */
  schedule(tenant: TenantContext, query: ScheduleQueryDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const seen = visibleTasks(tenant);
      const begins = sql`coalesce(${task.startDate}, ${task.dueDate})::date`;
      const ends = sql`coalesce(${task.dueDate}, ${task.startDate})::date`;
      const rows = await db
        .select({
          id: task.id,
          taskKey: task.taskKey,
          title: task.title,
          type: task.type,
          startDate: task.startDate,
          dueDate: task.dueDate,
          completedAt: task.completedAt,
          assigneeId: task.primaryAssigneeId,
        })
        .from(task)
        .where(
          and(
            seen,
            isNull(task.archivedAt),
            query.projectId ? eq(task.projectId, query.projectId) : undefined,
            sql`${begins} <= ${query.to.slice(0, 10)}`,
            sql`${ends} >= ${query.from.slice(0, 10)}`,
          ),
        )
        .orderBy(asc(begins), asc(task.taskKey))
        .limit(TASK_SCHEDULE_LIMIT + 1);
      const shown = rows.slice(0, TASK_SCHEDULE_LIMIT);
      const ids = shown.map((r) => r.id);
      const links = ids.length
        ? await db
            .select({
              from: taskLink.sourceTaskId,
              to: taskLink.targetTaskId,
            })
            .from(taskLink)
            .where(
              and(
                eq(taskLink.type, 'blocks'),
                inArray(taskLink.targetTaskId, ids),
                inArray(taskLink.sourceTaskId, ids),
              ),
            )
        : [];
      return {
        rows: shown.map((row) => ({
          ...row,
          blockedBy: links.filter((l) => l.to === row.id).map((l) => l.from),
        })),
        truncated: rows.length > shown.length,
      };
    });
  }

  /** Goals and epics across the projects the caller can see, with how far their children have got. */
  roadmap(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const items = await db
        .select({
          id: task.id,
          taskKey: task.taskKey,
          title: task.title,
          type: task.type,
          startDate: task.startDate,
          dueDate: task.dueDate,
          completedAt: task.completedAt,
          projectName: taskProject.name,
        })
        .from(task)
        .innerJoin(taskProject, eq(taskProject.id, task.projectId))
        .where(
          and(
            inArray(task.type, ['goal', 'epic']),
            isNull(task.archivedAt),
            isNull(taskProject.archivedAt),
            visibleTasks(tenant),
          ),
        )
        .orderBy(asc(task.dueDate), asc(task.taskKey))
        .limit(TASK_SCHEDULE_LIMIT);
      const ids = items.map((i) => i.id);
      const children = ids.length
        ? await db
            .select({
              parentId: task.parentId,
              total: sql<number>`count(*)::int`,
              done: sql<number>`count(${task.completedAt})::int`,
              first: sql<
                string | null
              >`min(coalesce(${task.startDate}, ${task.dueDate}))`,
              last: sql<
                string | null
              >`max(coalesce(${task.dueDate}, ${task.startDate}))`,
            })
            .from(task)
            .where(
              and(
                inArray(task.parentId, ids),
                isNull(task.archivedAt),
                visibleTasks(tenant),
              ),
            )
            .groupBy(task.parentId)
        : [];
      const byParent = new Map(children.map((c) => [c.parentId, c]));
      const results = ids.length
        ? await db
            .select()
            .from(taskKeyResult)
            .where(inArray(taskKeyResult.taskId, ids))
        : [];
      // An epic with no dates of its own spans its children's.
      return items.map((item) => {
        const under = byParent.get(item.id);
        return {
          ...item,
          startDate: item.startDate ?? under?.first ?? null,
          dueDate: item.dueDate ?? under?.last ?? null,
          total: under?.total ?? 0,
          done: under?.done ?? 0,
          keyResultPercent: goalPercent(
            results.filter((r) => r.taskId === item.id),
          ),
        };
      });
    });
  }
}
