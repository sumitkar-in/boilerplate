import {
  TASK_KEY_RESULT_LIMITS,
  type TaskKeyResult,
} from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { percent } from './domain/key-results';
import type { KeyResultDto } from './dto/key-result.dto';
import { taskKeyResult } from './entities/task-key-result';
import { requireTask } from './task-lookups';

/** Key results of a goal: whoever sees the goal reads them, whoever edits it keeps them. */
@Injectable()
export class TaskKeyResultsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, taskId: string): Promise<TaskKeyResult[]> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId);
      const rows = await db
        .select()
        .from(taskKeyResult)
        .where(eq(taskKeyResult.taskId, taskId))
        .orderBy(asc(taskKeyResult.createdAt));
      return rows.map(({ id, title, start, target, current }) => ({
        id,
        title,
        start,
        target,
        current,
        percent: percent({ start, target, current }),
      }));
    });
  }

  add(tenant: TenantContext, taskId: string, dto: KeyResultDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const goal = await requireTask(db, tenant, taskId, 'edit');
      if (goal.type !== 'goal')
        throw new ConflictException('Only goals have key results');
      const [{ kept }] = await db
        .select({ kept: count() })
        .from(taskKeyResult)
        .where(eq(taskKeyResult.taskId, taskId));
      if (kept >= TASK_KEY_RESULT_LIMITS.perGoal)
        throw new ConflictException('This goal has enough key results');
      const [row] = await db
        .insert(taskKeyResult)
        .values({ ...dto, taskId })
        .returning({ id: taskKeyResult.id });
      return row;
    });
  }

  update(tenant: TenantContext, taskId: string, id: string, dto: KeyResultDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [row] = await db
        .update(taskKeyResult)
        .set(dto)
        .where(and(eq(taskKeyResult.id, id), eq(taskKeyResult.taskId, taskId)))
        .returning({ id: taskKeyResult.id });
      if (!row) throw new NotFoundException('Key result not found');
      return row;
    });
  }

  remove(tenant: TenantContext, taskId: string, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [row] = await db
        .delete(taskKeyResult)
        .where(and(eq(taskKeyResult.id, id), eq(taskKeyResult.taskId, taskId)))
        .returning({ id: taskKeyResult.id });
      if (!row) throw new NotFoundException('Key result not found');
      return row;
    });
  }
}
