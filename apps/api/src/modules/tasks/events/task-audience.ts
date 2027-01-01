import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { MemberAccessService } from '../../../core/tenants/member-access.service';
import { DigestService } from '../../notifications';
import { task } from '../entities/task';
import { visibleTasks } from '../task-visibility';

/** Where notices that are not about one task lead. */
export const TIMESHEETS_LINK = '/tasks/timesheets';
export const REQUESTS_LINK = '/tasks/requests';
export const EXPORTS_LINK = '/tasks/exports';
const OWN_PAGES = new Set([TIMESHEETS_LINK, REQUESTS_LINK, EXPORTS_LINK]);

/**
 * Whether a person may be told about a task: the same rule that decides whether they could open it, applied to
 * them as they are now. There is deliberately no second copy of that rule here.
 */
@Injectable()
export class TaskAudience implements OnModuleInit {
  constructor(
    private readonly access: MemberAccessService,
    private readonly digests: DigestService,
  ) {}

  /** A digest is sent long after the event, so it asks again, about the task as it is then. */
  onModuleInit() {
    this.digests.registerCheck('tasks', async (db, tenantId, userId, link) => {
      // Addressed to the reader about their own weeks, requests or exports, or ones they decide: theirs while they
      // are a member.
      if (OWN_PAGES.has(link))
        return !!(await this.access.resolve(tenantId, userId));
      const [row] = await db
        .select({ id: task.id })
        .from(task)
        .where(eq(task.taskKey, link.slice('/tasks/'.length)));
      return !!row && this.canOpen(db, tenantId, userId, row.id);
    });
  }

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
