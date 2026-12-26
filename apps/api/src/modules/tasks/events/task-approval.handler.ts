import {
  APPROVAL_DECIDED_EVENT,
  TASK_APPROVAL_SUBJECT,
  TASK_EVENTS,
  TASKS_FEATURE_KEY,
} from '@boilerplate/contracts';
import { HttpException, Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { permits } from '../../../core/approvals';
import {
  EventRegistry,
  EventsService,
  type EventEnvelope,
  type EventHandlerContext,
} from '../../../core/events';
import { MemberAccessService } from '../../../core/tenants/member-access.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { taskApproval } from '../entities/task-approval';
import { task } from '../entities/task';
import { TasksService } from '../tasks.service';

type Outcome = {
  subject: string;
  subjectId: string;
  outcome: 'approved' | 'rejected';
};

/** Moves the task once approved, if the move still makes sense, and tells whoever asked. */
@Injectable()
export class TaskApprovalHandler implements OnModuleInit {
  constructor(
    private readonly registry: EventRegistry,
    private readonly events: EventsService,
    private readonly access: MemberAccessService,
    private readonly tasks: TasksService,
  ) {}

  onModuleInit() {
    this.registry.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'tasks.apply-approval',
      featureKey: TASKS_FEATURE_KEY,
      handle: (event, ctx) => this.handle(event, ctx),
    });
  }

  async handle(event: EventEnvelope, ctx: EventHandlerContext) {
    const { subject, subjectId, outcome } = event.payload as Outcome;
    if (subject !== TASK_APPROVAL_SUBJECT) return;
    const [waiting] = await ctx.tx
      .select()
      .from(taskApproval)
      .where(eq(taskApproval.id, subjectId))
      .for('update');
    if (waiting?.state !== 'pending') return;
    const state =
      outcome === 'rejected' ? 'rejected' : await this.move(ctx, waiting);
    await ctx.tx
      .update(taskApproval)
      .set({ state, decidedAt: new Date() })
      .where(eq(taskApproval.id, waiting.id));
    await this.events.publish(ctx.tx, {
      type: TASK_EVENTS.approvalDecided,
      payload: {
        taskId: waiting.taskId,
        userIds: [waiting.requestedBy],
        outcome: state,
      },
      actorId: event.actorId,
    });
  }

  /** Made as the person who asked, with the access they have now, against the task as it is now. */
  private async move(
    ctx: EventHandlerContext,
    waiting: typeof taskApproval.$inferSelect,
  ): Promise<'applied' | 'stale'> {
    const [row] = await ctx.tx
      .select()
      .from(task)
      .where(eq(task.id, waiting.taskId))
      .for('update');
    if (!row || row.archivedAt || row.status !== waiting.fromStatus)
      return 'stale';
    const member = await this.access.resolve(
      ctx.tenant.id,
      waiting.requestedBy,
    );
    if (!member) return 'stale';
    const caller = {
      tenantId: ctx.tenant.id,
      schemaName: ctx.tenant.schemaName,
      userId: waiting.requestedBy,
      role: member.role,
      roleKey: member.roleKey,
      permissions: member.permissions,
      isSuperAdmin: member.isSuperAdmin,
    } as TenantContext;
    if (!permits(caller, 'modules:update')) return 'stale';
    try {
      await ctx.tx.transaction((savepoint) =>
        this.tasks.applyApproved(savepoint, caller, row.id, waiting.toStatus),
      );
    } catch (err) {
      // A refusal (full, incomplete, no longer theirs) is an answer; anything else is retried.
      if (err instanceof HttpException) return 'stale';
      throw err;
    }
    return 'applied';
  }
}
