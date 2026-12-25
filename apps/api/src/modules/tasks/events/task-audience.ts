import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { MemberAccessService } from '../../../core/tenants/member-access.service';
import { task } from '../entities/task';
import { visibleTasks } from '../task-visibility';

/**
 * Whether a person may be told about a task: the same rule that decides whether they could open it, applied to
 * them as they are now. There is deliberately no second copy of that rule here.
 */
@Injectable()
export class TaskAudience {
  constructor(private readonly access: MemberAccessService) {}

  async canOpen(
    db: NodePgDatabase,
    tenantId: string,
    userId: string,
    taskId: string,
  ): Promise<boolean> {
    const member = await this.access.resolve(tenantId, userId);
    if (!member) return false;
    const [row] = await db
      .select({ id: task.id })
      .from(task)
      .where(
        and(
          eq(task.id, taskId),
          visibleTasks({
            userId,
            role: member.role,
            roleKey: member.roleKey,
            isSuperAdmin: member.isSuperAdmin,
          }),
        ),
      );
    return !!row;
  }
}
