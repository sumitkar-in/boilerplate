import { TASK_EVENTS, TASKS_FEATURE_KEY } from '@boilerplate/contracts';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  EventRegistry,
  type EventEnvelope,
  type EventHandlerContext,
} from '../../../core/events';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { NotificationsService } from '../../notifications/notifications.service';
import { taskComment } from '../entities/task-comment';
import { task } from '../entities/task';
import { TaskPeopleService } from '../task-people.service';

type Payload = { taskId: string; commentId?: string; fields?: string[] };

/** Updates worth an email; description or label edits are not. */
const NOTIFY_FIELDS = new Set([
  'status',
  'priority',
  'dueDate',
  'primaryAssigneeId',
  'assigneeIds',
]);

const NOTIFICATIONS_FEATURE_KEY = 'notifications';

/** Emails assignees, watchers and mentioned people about task events. */
@Injectable()
export class TaskNotificationsHandler implements OnModuleInit {
  constructor(
    private readonly registry: EventRegistry,
    private readonly features: FeatureFlagsService,
    private readonly notifications: NotificationsService,
    private readonly people: TaskPeopleService,
  ) {}

  onModuleInit() {
    for (const eventType of Object.values(TASK_EVENTS))
      this.registry.register({
        eventType,
        name: `tasks.notify-${eventType.split('.').slice(1).join('-')}`,
        featureKey: TASKS_FEATURE_KEY,
        handle: (event, ctx) => this.handle(event, ctx),
      });
  }

  async handle(event: EventEnvelope, ctx: EventHandlerContext) {
    const payload = event.payload as Payload;
    if (
      event.type === TASK_EVENTS.updated &&
      !payload.fields?.some((field) => NOTIFY_FIELDS.has(field))
    )
      return;
    if (
      !(await this.features.isEnabled(ctx.tenant.id, NOTIFICATIONS_FEATURE_KEY))
    )
      return;
    const [row] = await ctx.tx
      .select()
      .from(task)
      .where(eq(task.id, payload.taskId))
      .limit(1);
    if (!row) return;

    const [comment] = payload.commentId
      ? await ctx.tx
          .select()
          .from(taskComment)
          .where(eq(taskComment.id, payload.commentId))
          .limit(1)
      : [];
    const emails = await this.people.employeeEmails(
      ctx.tx,
      Array.from(
        new Set([
          ...row.assigneeIds,
          ...row.watcherIds,
          ...(comment?.mentionIds ?? []),
        ]),
      ),
    );
    const actor = event.actorId
      ? await this.people.userEmail(event.actorId)
      : null;
    const tenant = {
      tenantId: ctx.tenant.id,
      schemaName: ctx.tenant.schemaName,
    } as TenantContext;
    const subject = `[${row.taskKey}] ${subjectFor(event.type)}: ${row.title}`;
    const body = comment ? comment.body : subject;
    for (const email of new Set(emails)) {
      if (email !== actor)
        await this.notifications.sendEmail(tenant, email, subject, body);
    }
  }
}

function subjectFor(type: string): string {
  if (type === TASK_EVENTS.created) return 'New task';
  if (type === TASK_EVENTS.commented) return 'New comment';
  if (type === TASK_EVENTS.due) return 'Due soon';
  return 'Task updated';
}
