import { TaskIntakeService } from './task-intake.service';
import type { TaskRequest } from '@boilerplate/contracts';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { InboxService } from '../notifications/inbox.service';
import type {
  AcceptRequestDto,
  CreateRequestDto,
  QueryRequestsDto,
} from './dto/request.dto';
import { REQUESTS_LINK } from './events/task-audience';
import { task } from './entities/task';
import { taskRequest } from './entities/task-request';
import { requireProject } from './task-lookups';
import { TaskPeopleService } from './task-people.service';
import { visibleTasks } from './task-visibility';
import { TasksService } from './tasks.service';

type Row = typeof taskRequest.$inferSelect;

const listConfig: ListQueryConfig = {
  fields: {
    title: taskRequest.title,
    requesterName: taskRequest.requesterName,
    createdAt: taskRequest.createdAt,
  },
  searchFields: ['title', 'requesterName'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** A project's intake queue: anyone who sees the project may ask, those who edit it decide. */
@Injectable()
export class TaskRequestsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tasks: TasksService,
    private readonly people: TaskPeopleService,
    private readonly inbox: InboxService,
    private readonly features: FeatureFlagsService,
    private readonly intake: TaskIntakeService,
  ) {}

  list(tenant: TenantContext, query: QueryRequestsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { projectId, status } = query;
      if (projectId) await requireProject(db, tenant, projectId, 'edit');
      const page = await listAndCount(db, taskRequest, query, listConfig, [
        projectId
          ? eq(taskRequest.projectId, projectId)
          : eq(taskRequest.requesterUserId, tenant.userId),
        ...(status ? [eq(taskRequest.status, status)] : []),
      ]);
      return {
        ...page,
        rows: await this.present(db, tenant, page.rows),
      };
    });
  }

  create(tenant: TenantContext, dto: CreateRequestDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const project = await requireProject(db, tenant, dto.projectId, 'view');
      if (project.archivedAt)
        throw new ConflictException('Project is archived');
      const email = await this.people.userEmail(tenant.userId);
      return this.intake.add(db, tenant, {
        projectId: dto.projectId,
        title: dto.title,
        details: dto.details ?? '',
        requesterUserId: tenant.userId,
        requesterName: email ?? tenant.userId,
      });
    });
  }

  /** Makes the task and closes the request together, so a request becomes one task at most. */
  accept(tenant: TenantContext, id: string, dto: AcceptRequestDto) {
    return this.decide(tenant, id, 'accepted', null, async (tx, row) => {
      const made = await this.tasks.insert(tx, tenant, {
        projectId: row.projectId,
        title: row.title,
        description:
          `${row.details}\n\nRequested by ${row.requesterName}`.trim(),
        priority: dto.priority,
      });
      await tx
        .update(taskRequest)
        .set({ taskId: made.id })
        .where(eq(taskRequest.id, row.id));
      return { taskKey: made.taskKey };
    });
  }

  decline(tenant: TenantContext, id: string, note: string) {
    return this.decide(tenant, id, 'declined', note, () =>
      Promise.resolve({ taskKey: null }),
    );
  }

  private decide(
    tenant: TenantContext,
    id: string,
    status: 'accepted' | 'declined',
    note: string | null,
    act: (tx: NodePgDatabase, row: Row) => Promise<{ taskKey: string | null }>,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [found] = await tx
          .select()
          .from(taskRequest)
          .where(eq(taskRequest.id, id))
          .for('update');
        if (!found) throw new NotFoundException('Request not found');
        // A queue you cannot see holds no request you can find.
        await requireProject(tx, tenant, found.projectId, 'edit');
        if (found.status !== 'new')
          throw new ConflictException('This request has already been decided');
        await tx
          .update(taskRequest)
          .set({
            status,
            note,
            decidedBy: tenant.userId,
            decidedAt: new Date(),
          })
          .where(eq(taskRequest.id, id));
        const result = await act(tx, found);
        await this.tell(tx, tenant, found, status);
        return { id, status, ...result };
      }),
    );
  }

  private async tell(
    db: NodePgDatabase,
    tenant: TenantContext,
    row: Row,
    status: string,
  ) {
    const userId = row.requesterUserId;
    if (!userId || userId === tenant.userId) return;
    if (!(await this.features.isEnabled(tenant.tenantId, 'notifications')))
      return;
    const email = await this.people.memberEmail(tenant.tenantId, userId);
    if (!email) return;
    const title = `Your request was ${status}: ${row.title}`;
    await this.inbox.notify(db, tenant, {
      eventId: row.id,
      link: REQUESTS_LINK,
      recipients: [
        { userId, email, type: 'tasks.request', title, body: title },
      ],
    });
  }

  private async present(
    db: NodePgDatabase,
    tenant: TenantContext,
    rows: Row[],
  ): Promise<TaskRequest[]> {
    const ids = rows.flatMap((r) => (r.taskId ? [r.taskId] : []));
    const seen = ids.length
      ? await db
          .select({ id: task.id, key: task.taskKey })
          .from(task)
          .where(and(inArray(task.id, ids), visibleTasks(tenant)))
      : [];
    const keys = new Map(seen.map((t) => [t.id, t.key]));
    const missed = await this.intake.breaches(
      db,
      rows.map((r) => r.id),
    );
    return rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      title: r.title,
      details: r.details,
      requesterName: r.requesterName,
      status: r.status,
      note: r.note,
      taskKey: keys.get(r.taskId ?? '') ?? null,
      createdAt: r.createdAt.toISOString(),
      decisionDueAt: r.decisionDueAt?.toISOString() ?? null,
      finishDueAt: r.finishDueAt?.toISOString() ?? null,
      breaches: missed.filter((m) => m.requestId === r.id).map((m) => m.kind),
    }));
  }
}
