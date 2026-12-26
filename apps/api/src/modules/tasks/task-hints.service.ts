import { TASK_SIMILARITY, type TaskHints } from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { rankBySimilarity } from './domain/similarity';
import { suggest } from './domain/suggest';
import type { TaskHintsQueryDto } from './dto/hints.dto';
import { task } from './entities/task';
import { requireProject } from './task-lookups';
import { taskToday } from './task-today';
import { visibleTasks } from './task-visibility';

/** Help while a task is being written, worked out from the project's own tasks. */
@Injectable()
export class TaskHintsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
  ) {}

  async hints(
    tenant: TenantContext,
    { projectId, title }: TaskHintsQueryDto,
  ): Promise<TaskHints> {
    const today = await taskToday(this.clock, tenant);
    const rows = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      return db
        .select({
          id: task.id,
          taskKey: task.taskKey,
          title: task.title,
          status: task.status,
          priority: task.priority,
          assigneeId: task.primaryAssigneeId,
          createdAt: task.createdAt,
          completedAt: task.completedAt,
        })
        .from(task)
        .where(
          and(
            eq(task.projectId, projectId),
            isNull(task.archivedAt),
            visibleTasks(tenant),
          ),
        )
        .orderBy(desc(task.createdAt))
        .limit(TASK_SIMILARITY.compared);
    });
    const related = rankBySimilarity(title, rows, TASK_SIMILARITY.related);
    return {
      similar: related
        .filter((r) => r.score >= TASK_SIMILARITY.duplicate)
        .slice(0, TASK_SIMILARITY.shown)
        .map(({ item: { id, taskKey, title, status } }) => ({
          id,
          taskKey,
          title,
          status,
        })),
      suggestion: suggest(
        related.map((r) => r.item),
        today,
        TASK_SIMILARITY.agreeing,
      ),
    };
  }
}
