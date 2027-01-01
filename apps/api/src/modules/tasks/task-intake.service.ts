import { TASKS_FEATURE_KEY, type TaskSla } from '@boilerplate/contracts';
import { Injectable } from '@nestjs/common';
import {
  and,
  eq,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { randomUUID } from 'node:crypto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { InboxService, type Recipient } from '../notifications/inbox.service';
import { REQUESTS_LINK } from './events/task-audience';
import { task } from './entities/task';
import { taskRequest } from './entities/task-request';
import { taskSlaBreach, taskSlaPolicy } from './entities/task-sla';
import { projectPeople } from './project-roles';
import { requireProject } from './task-lookups';
import { TaskPeopleService } from './task-people.service';

type NewRequest = Omit<
  typeof taskRequest.$inferInsert,
  'decisionDueAt' | 'finishDueAt'
>;

const after = (hours: number | null | undefined, from: Date) =>
  hours ? new Date(from.getTime() + hours * 3_600_000) : null;

/** What happens to a request on arrival, and watching the promises made about it. */
@Injectable()
export class TaskIntakeService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly people: TaskPeopleService,
    private readonly inbox: InboxService,
    private readonly features: FeatureFlagsService,
  ) {}

  policy(tenant: TenantContext, projectId: string): Promise<TaskSla> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'edit');
      return this.targets(db, projectId);
    });
  }

  setPolicy(tenant: TenantContext, projectId: string, sla: TaskSla) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      await db
        .insert(taskSlaPolicy)
        .values({ projectId, ...sla })
        .onConflictDoUpdate({ target: taskSlaPolicy.projectId, set: sla });
      return sla;
    });
  }

  /** The one way a request gets into a queue: its targets are fixed and the project's managers told. */
  async add(db: NodePgDatabase, tenant: TenantContext, values: NewRequest) {
    const sla = await this.targets(db, values.projectId);
    const now = new Date();
    const [row] = await db
      .insert(taskRequest)
      .values({
        ...values,
        decisionDueAt: after(sla.decisionHours, now),
        finishDueAt: after(sla.finishHours, now),
      })
      .returning({ id: taskRequest.id });
    await this.tellManagers(
      db,
      tenant,
      values.projectId,
      randomUUID(),
      `New request: ${values.title}`,
      values.requesterUserId ?? null,
    );
    return row;
  }

  /** Records each missed target once and tells the managers. Runs in the worker. */
  async sweep(db: NodePgDatabase, tenant: TenantContext, at = new Date()) {
    const open = ne(taskRequest.status, 'declined');
    const late: ['decision' | 'finish', SQL][] = [
      [
        'decision',
        and(
          lt(taskRequest.decisionDueAt, at),
          or(
            isNull(taskRequest.decidedAt),
            sql`${taskRequest.decidedAt} > ${taskRequest.decisionDueAt}`,
          ),
        )!,
      ],
      [
        'finish',
        and(
          open,
          lt(taskRequest.finishDueAt, at),
          sql`not exists (select 1 from ${task} where ${task.id} = ${taskRequest.taskId} and ${task.completedAt} <= ${taskRequest.finishDueAt})`,
        )!,
      ],
    ];
    let found = 0;
    for (const [kind, condition] of late) {
      const rows = await db
        .select({
          id: taskRequest.id,
          projectId: taskRequest.projectId,
          title: taskRequest.title,
        })
        .from(taskRequest)
        .where(
          and(
            condition,
            sql`not exists (select 1 from ${taskSlaBreach} where ${taskSlaBreach.requestId} = ${taskRequest.id} and ${taskSlaBreach.kind} = ${kind})`,
          ),
        );
      for (const row of rows) {
        const [breach] = await db
          .insert(taskSlaBreach)
          .values({ requestId: row.id, kind })
          .onConflictDoNothing()
          .returning({ id: taskSlaBreach.id });
        if (!breach) continue;
        found += 1;
        const what = kind === 'decision' ? 'answer' : 'finish';
        await this.tellManagers(
          db,
          tenant,
          row.projectId,
          breach.id,
          `Target to ${what} missed: ${row.title}`,
          null,
        );
      }
    }
    return found;
  }

  /** The targets missed, by request. */
  async breaches(db: NodePgDatabase, requestIds: string[]) {
    return requestIds.length
      ? db
          .select()
          .from(taskSlaBreach)
          .where(inArray(taskSlaBreach.requestId, requestIds))
      : [];
  }

  private async targets(
    db: NodePgDatabase,
    projectId: string,
  ): Promise<TaskSla> {
    const [row] = await db
      .select()
      .from(taskSlaPolicy)
      .where(eq(taskSlaPolicy.projectId, projectId));
    return {
      decisionHours: row?.decisionHours ?? null,
      finishHours: row?.finishHours ?? null,
    };
  }

  private async tellManagers(
    db: NodePgDatabase,
    tenant: TenantContext,
    projectId: string,
    eventId: string,
    title: string,
    except: string | null,
  ) {
    if (
      !(await this.features.isEnabled(tenant.tenantId, TASKS_FEATURE_KEY)) ||
      !(await this.features.isEnabled(tenant.tenantId, 'notifications'))
    )
      return;
    const recipients: Recipient[] = [];
    for (const { userId, role } of await projectPeople(db, projectId)) {
      if (role !== 'manager' || userId === except) continue;
      const email = await this.people.memberEmail(tenant.tenantId, userId);
      if (email)
        recipients.push({
          userId,
          email,
          type: 'tasks.request',
          title,
          body: title,
        });
    }
    await this.inbox.notify(db, tenant, {
      eventId,
      link: REQUESTS_LINK,
      recipients,
    });
  }
}
