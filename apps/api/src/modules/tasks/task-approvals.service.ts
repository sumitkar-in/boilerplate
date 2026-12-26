import { TASK_APPROVAL_SUBJECT, TASK_EVENTS } from '@boilerplate/contracts';
import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ApprovalsService, ApproversService } from '../../core/approvals';
import { EventsService } from '../../core/events';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { taskApproval } from './entities/task-approval';
import { taskProject } from './entities/task-project';
import type { task } from './entities/task';
import { projectPeople } from './project-roles';

type TaskRow = typeof task.$inferSelect;

/** A task waiting for someone to let it into a status. The task itself does not move until they do. */
@Injectable()
export class TaskApprovalsService implements OnModuleInit {
  constructor(
    private readonly approvals: ApprovalsService,
    private readonly approvers: ApproversService,
    private readonly events: EventsService,
  ) {}

  onModuleInit() {
    this.approvers.register(
      'project_managers',
      async (db, _tenant, _employee, rule) =>
        (await projectPeople(db, rule.projectId!))
          .filter((m) => m.role === 'manager')
          .map((m) => m.userId),
    );
  }

  /** Project managers decide; a sole manager asking for themselves goes to the owner. */
  async request(
    tx: NodePgDatabase,
    tenant: TenantContext,
    row: TaskRow,
    to: { key: string; name: string },
  ) {
    await this.withdraw(tx, tenant, [row.id]);
    const [waiting] = await tx
      .insert(taskApproval)
      .values({
        taskId: row.id,
        fromStatus: row.status,
        toStatus: to.key,
        requestedBy: tenant.userId,
      })
      .returning();
    const managed = (await projectPeople(tx, row.projectId)).some(
      (m) => m.role === 'manager' && m.userId !== tenant.userId,
    );
    const [project] = await tx
      .select({ visibility: taskProject.visibility })
      .from(taskProject)
      .where(eq(taskProject.id, row.projectId));
    // A chain may name someone who cannot open the task, so a hidden task gives away only its key.
    const hidden = row.restricted || project.visibility === 'private';
    const request = await this.approvals.submit(tx, tenant, {
      subject: TASK_APPROVAL_SUBJECT,
      subjectId: waiting.id,
      title: hidden
        ? `${row.taskKey} to ${to.name}`
        : `${row.taskKey} ${row.title} to ${to.name}`.slice(0, 200),
      subjectUserId: tenant.userId,
      fallbackSteps: [
        {
          approver: managed
            ? { type: 'project_managers', projectId: row.projectId }
            : { type: 'role', roleKey: 'owner' },
        },
      ],
    });
    const userIds = await this.approvals.assignees(tx, request.id);
    // Otherwise it would wait for ever: nobody may decide their own request.
    if (!userIds.length)
      throw new ConflictException(
        `"${to.name}" needs approval, and there is nobody else who can give it`,
      );
    await tx
      .update(taskApproval)
      .set({ approvalRequestId: request.id })
      .where(eq(taskApproval.id, waiting.id));
    await this.events.publish(tx, {
      type: TASK_EVENTS.approvalRequested,
      payload: { taskId: row.id, userIds },
      actorId: tenant.userId,
    });
  }

  /** The task moved some other way, or is going: nobody need decide any more. */
  async withdraw(tx: NodePgDatabase, tenant: TenantContext, taskIds: string[]) {
    if (!taskIds.length) return;
    const gone = await tx
      .update(taskApproval)
      .set({ state: 'withdrawn', decidedAt: new Date() })
      .where(
        and(
          inArray(taskApproval.taskId, taskIds),
          eq(taskApproval.state, 'pending'),
        ),
      )
      .returning({ id: taskApproval.id });
    for (const { id } of gone)
      await this.approvals.withdraw(tx, tenant, TASK_APPROVAL_SUBJECT, id);
  }
}
