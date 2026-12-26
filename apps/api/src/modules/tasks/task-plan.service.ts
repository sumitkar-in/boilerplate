import {
  TASK_BASELINE_LIMITS,
  TASK_SCHEDULE_LIMIT,
  type TaskPlan,
  type TaskSlip,
} from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { criticalPath } from './domain/critical-path';
import type { CreateBaselineDto } from './dto/baseline.dto';
import { task } from './entities/task';
import { taskBaseline, type BaselineEntry } from './entities/task-baseline';
import { taskLink } from './entities/task-collab';
import { requireProject } from './task-lookups';
import { visibleTasks } from './task-visibility';

const DAY = 86_400_000;
const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const between = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** Days a task takes, counting both ends; a task with one date takes a day. */
const duration = (start: string | null, due: string | null) =>
  start && due ? Math.max(1, between(start, due) + 1) : 1;

/** Baselines of a project's dates, and what its plan says now. */
@Injectable()
export class TaskPlanService {
  constructor(private readonly tenantDb: TenantDbService) {}

  baselines(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      return db
        .select({
          id: taskBaseline.id,
          name: taskBaseline.name,
          createdAt: taskBaseline.createdAt,
        })
        .from(taskBaseline)
        .where(eq(taskBaseline.projectId, projectId))
        .orderBy(desc(taskBaseline.createdAt));
    });
  }

  save(tenant: TenantContext, projectId: string, dto: CreateBaselineDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const [{ kept }] = await db
        .select({ kept: count() })
        .from(taskBaseline)
        .where(eq(taskBaseline.projectId, projectId));
      if (kept >= TASK_BASELINE_LIMITS.perProject)
        throw new ConflictException('Delete an old baseline first');
      // Every dated task is kept; what a reader may see is decided when it is compared.
      const rows = await db
        .select()
        .from(task)
        .where(and(eq(task.projectId, projectId), isNull(task.archivedAt)));
      const entries: BaselineEntry[] = rows.map((row) => ({
        taskId: row.id,
        startDate: day(row.startDate),
        dueDate: day(row.dueDate),
      }));
      const [saved] = await db
        .insert(taskBaseline)
        .values({ ...dto, projectId, entries, createdBy: tenant.userId })
        .returning({ id: taskBaseline.id });
      return saved;
    });
  }

  remove(tenant: TenantContext, projectId: string, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const [row] = await db
        .delete(taskBaseline)
        .where(
          and(eq(taskBaseline.id, id), eq(taskBaseline.projectId, projectId)),
        )
        .returning({ id: taskBaseline.id });
      if (!row) throw new NotFoundException('Baseline not found');
      return row;
    });
  }

  plan(
    tenant: TenantContext,
    projectId: string,
    baselineId?: string,
  ): Promise<TaskPlan> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      const found = await db
        .select()
        .from(task)
        .where(
          and(
            eq(task.projectId, projectId),
            isNull(task.archivedAt),
            visibleTasks(tenant),
          ),
        )
        .orderBy(asc(task.startDate), asc(task.taskKey))
        .limit(TASK_SCHEDULE_LIMIT + 1);
      const rows = found.slice(0, TASK_SCHEDULE_LIMIT);
      const path = await this.path(db, rows);
      const byId = new Map(rows.map((r) => [r.id, r]));
      const compared = baselineId
        ? await this.compare(db, projectId, baselineId, rows)
        : { slips: [], addedSince: 0 };
      return {
        critical: path.ids.map((id) => {
          const { taskKey, title } = byId.get(id)!;
          return { taskId: id, taskKey, title };
        }),
        length: path.length,
        cycle: path.cycle,
        truncated: found.length > rows.length,
        ...compared,
      };
    });
  }

  /** Only dated tasks take part: one without dates has no length. */
  private async path(db: NodePgDatabase, rows: (typeof task.$inferSelect)[]) {
    const dated = rows.filter((r) => r.startDate || r.dueDate);
    const ids = dated.map((r) => r.id);
    const links = ids.length
      ? await db
          .select({ from: taskLink.sourceTaskId, to: taskLink.targetTaskId })
          .from(taskLink)
          .where(
            and(
              eq(taskLink.type, 'blocks'),
              inArray(taskLink.sourceTaskId, ids),
              inArray(taskLink.targetTaskId, ids),
            ),
          )
      : [];
    return criticalPath(
      dated.map((r) => ({
        id: r.id,
        duration: duration(day(r.startDate), day(r.dueDate)),
      })),
      links,
    );
  }

  private async compare(
    db: NodePgDatabase,
    projectId: string,
    baselineId: string,
    rows: (typeof task.$inferSelect)[],
  ) {
    const [baseline] = await db
      .select()
      .from(taskBaseline)
      .where(
        and(
          eq(taskBaseline.id, baselineId),
          eq(taskBaseline.projectId, projectId),
        ),
      );
    if (!baseline) throw new NotFoundException('Baseline not found');
    const before = new Map(baseline.entries.map((e) => [e.taskId, e]));
    const slips: TaskSlip[] = [];
    for (const row of rows) {
      const then = before.get(row.id);
      const due = day(row.dueDate);
      if (!then || then.dueDate === due) continue;
      slips.push({
        taskId: row.id,
        taskKey: row.taskKey,
        title: row.title,
        baselineDue: then.dueDate,
        due,
        slipDays: then.dueDate && due ? between(then.dueDate, due) : null,
      });
    }
    return {
      slips,
      addedSince: rows.filter((r) => !before.has(r.id)).length,
    };
  }
}
