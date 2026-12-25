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
import { taskProject } from '../entities/task-project';
import { taskViewer } from '../entities/task-viewer';
import { taskProjectMember } from '../entities/task-project-member';
import { task } from '../entities/task';
import { TaskPeopleService } from '../task-people.service';

type Payload = {
  taskId: string;
  commentId?: string;
  fields?: string[];
  userId?: string;
};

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

  /** Who may open this task, as addresses; null when anyone may be told. */
  private async allowedEmails(
    ctx: EventHandlerContext,
    row: typeof task.$inferSelect,
  ) {
    const [project] = await ctx.tx
      .select({ visibility: taskProject.visibility })
      .from(taskProject)
      .where(eq(taskProject.id, row.projectId));
    const closed = project?.visibility === 'private';
    if (!closed && !row.restricted) return null;
    const members = await ctx.tx
      .select()
      .from(taskProjectMember)
      .where(eq(taskProjectMember.projectId, row.projectId));
    let ids = members.map((m) => m.userId);
    if (row.restricted) {
      const listed = await ctx.tx
        .select({ userId: taskViewer.userId })
        .from(taskViewer)
        .where(eq(taskViewer.taskId, row.id));
      const wanted = [
        ...listed.map((v) => v.userId),
        ...(row.createdBy ? [row.createdBy] : []),
      ];
      const managers = members.filter((m) => m.role === 'manager');
      // In a private project a listed person must also be a member.
      ids = [
        ...managers.map((m) => m.userId),
        ...(closed ? wanted.filter((id) => ids.includes(id)) : wanted),
      ];
    }
    ids.push(...(await this.people.adminUserIds(ctx.tenant.id)));
    const emails = await Promise.all(
      [...new Set(ids)].map((id) => this.people.userEmail(id)),
    );
    return new Set(emails.filter((e): e is string => !!e));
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
    // A personal reminder goes to the person who asked for it and nobody else.
    const own = payload.userId
      ? await this.people.userEmail(payload.userId)
      : null;
    const emails = payload.userId
      ? own
        ? [own]
        : []
      : await this.people.employeeEmails(
          ctx.tx,
          Array.from(
            new Set([
              ...row.assigneeIds,
              ...row.watcherIds,
              ...(comment?.mentionIds ?? []),
            ]),
          ),
        );
    const allowed = await this.allowedEmails(ctx, row);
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
      if (email !== actor && (!allowed || allowed.has(email)))
        await this.notifications.sendEmail(tenant, email, subject, body);
    }
  }
}

function subjectFor(type: string): string {
  if (type === TASK_EVENTS.created) return 'New task';
  if (type === TASK_EVENTS.commented) return 'New comment';
  if (type === TASK_EVENTS.due) return 'Due soon';
  if (type === TASK_EVENTS.reminder) return 'Your reminder';
  return 'Task updated';
}
