import { TASK_LIMITS } from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { taskReminder } from './entities/task-reminder';
import { requireTask } from './task-lookups';

/** A person's own reminders on a task they can see. Nobody else reads or changes them. */
@Injectable()
export class TaskRemindersService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, taskId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId);
      return db
        .select()
        .from(taskReminder)
        .where(
          and(
            eq(taskReminder.taskId, taskId),
            eq(taskReminder.userId, tenant.userId),
            isNull(taskReminder.sentAt),
          ),
        )
        .orderBy(asc(taskReminder.remindAt));
    });
  }

  async add(tenant: TenantContext, taskId: string, remindAt: string) {
    const at = new Date(remindAt);
    if (at.getTime() <= Date.now())
      throw new BadRequestException('Choose a time in the future');
    if (
      (await this.list(tenant, taskId)).length >= TASK_LIMITS.remindersPerTask
    )
      throw new ConflictException('Too many reminders on this task');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(taskReminder)
        .values({ taskId, userId: tenant.userId, remindAt: at })
        .returning(),
    );
    return row;
  }

  async remove(tenant: TenantContext, taskId: string, id: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(taskReminder)
        .where(
          and(
            eq(taskReminder.id, id),
            eq(taskReminder.taskId, taskId),
            eq(taskReminder.userId, tenant.userId),
          ),
        )
        .returning({ id: taskReminder.id }),
    );
    if (!rows.length) throw new NotFoundException('Reminder not found');
    return { ok: true as const };
  }
}
