import { TASK_LIMITS } from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { StopTimerDto } from './dto/time.dto';
import { task } from './entities/task';
import { taskTimeLog } from './entities/task-collab';
import { taskTimer } from './entities/task-time';
import { requireTask } from './task-lookups';
import { assertDayOpen } from './time-lock';

const MINUTE = 60_000;

@Injectable()
export class TaskTimersService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The caller's running timer, if any. */
  current(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({
          taskId: taskTimer.taskId,
          taskKey: task.taskKey,
          startedAt: taskTimer.startedAt,
        })
        .from(taskTimer)
        .innerJoin(task, eq(task.id, taskTimer.taskId))
        .where(eq(taskTimer.userId, tenant.userId));
      return { timer: row ?? null };
    });
  }

  start(tenant: TenantContext, taskId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [row] = await db
        .insert(taskTimer)
        .values({ userId: tenant.userId, taskId })
        .onConflictDoNothing()
        .returning();
      if (!row) throw new ConflictException('Stop your running timer first');
      return row;
    });
  }

  /** Turns the timer into a time log. It keeps running if that is refused. */
  stop(tenant: TenantContext, dto: StopTimerDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [timer] = await tx
          .delete(taskTimer)
          .where(eq(taskTimer.userId, tenant.userId))
          .returning();
        if (!timer) throw new NotFoundException('No timer is running');
        await requireTask(tx, tenant, timer.taskId, 'edit');
        const spentOn = dto.spentOn.slice(0, 10);
        await assertDayOpen(tx, tenant.userId, spentOn);
        const elapsed = Math.round(
          (Date.now() - timer.startedAt.getTime()) / MINUTE,
        );
        const [row] = await tx
          .insert(taskTimeLog)
          .values({
            taskId: timer.taskId,
            userId: tenant.userId,
            minutes: Math.min(Math.max(elapsed, 1), TASK_LIMITS.minutes),
            note: dto.note?.trim() ?? '',
            billable: dto.billable ?? false,
            spentOn,
          })
          .returning();
        return row;
      }),
    );
  }

  async discard(tenant: TenantContext) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(taskTimer).where(eq(taskTimer.userId, tenant.userId)),
    );
    return { ok: true };
  }
}
