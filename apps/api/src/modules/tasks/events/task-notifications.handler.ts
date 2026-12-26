import {
  TASK_EVENTS,
  TASKS_FEATURE_KEY,
  type NotificationType,
} from '@boilerplate/contracts';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  EventRegistry,
  type EventEnvelope,
  type EventHandlerContext,
} from '../../../core/events';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { InboxService, type Recipient } from '../../notifications';
import { taskComment } from '../entities/task-comment';
import { taskProject } from '../entities/task-project';
import { task } from '../entities/task';
import { TaskPeopleService } from '../task-people.service';
import { TaskAudience } from './task-audience';

type Payload = {
  taskId: string;
  commentId?: string;
  fields?: string[];
  userId?: string;
  /** Who an approval notice is for. */
  userIds?: string[];
  outcome?: string;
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

/** Tells assignees, watchers and mentioned people about task events, in the app and by email. */
@Injectable()
export class TaskNotificationsHandler implements OnModuleInit {
  constructor(
    private readonly registry: EventRegistry,
    private readonly features: FeatureFlagsService,
    private readonly inbox: InboxService,
    private readonly audience: TaskAudience,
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
    // Mentioned people are told they were mentioned, whatever else they are to the task.
    const mentioned = new Set(
      await this.people.employeeEmails(ctx.tx, comment?.mentionIds ?? []),
    );
    // Whoever started the thread hears of replies to it.
    const [parent] = comment?.parentId
      ? await ctx.tx
          .select({ by: taskComment.authorUserId })
          .from(taskComment)
          .where(eq(taskComment.id, comment.parentId))
      : [];
    const starter = parent?.by
      ? await this.people.memberEmail(ctx.tenant.id, parent.by)
      : null;
    // A personal reminder goes to the person who asked for it and nobody else.
    const own = payload.userId
      ? await this.people.memberEmail(ctx.tenant.id, payload.userId)
      : null;
    const named = await Promise.all(
      (payload.userIds ?? []).map((id) =>
        this.people.memberEmail(ctx.tenant.id, id),
      ),
    );
    const emails = payload.userIds
      ? named.filter((e): e is string => !!e)
      : payload.userId
        ? own
          ? [own]
          : []
        : [
            ...(await this.people.employeeEmails(ctx.tx, [
              ...row.assigneeIds,
              ...row.watcherIds,
            ])),
            ...mentioned,
            ...(starter ? [starter] : []),
          ];
    const actor = event.actorId
      ? await this.people.userEmail(event.actorId)
      : null;
    const logins = await this.people.userIdsByEmail(ctx.tenant.id, [
      ...new Set(emails),
    ]);
    const open = await this.isOpenToAll(ctx, row);
    const departed = await this.people.departed(ctx.tenant.id, [
      ...new Set(emails),
    ]);
    const recipients: Recipient[] = [];
    for (const email of new Set(emails)) {
      if (email === actor || departed.has(email)) continue;
      const userId = logins.get(email);
      // Someone with no login has no access to check, so they hear only of tasks that hide from nobody.
      const may = userId
        ? await this.audience.canOpen(ctx.tx, ctx.tenant.id, userId, row.id)
        : open;
      if (!may) continue;
      const type: NotificationType = mentioned.has(email)
        ? 'tasks.mentioned'
        : (event.type as NotificationType);
      const title = `[${row.taskKey}] ${subjectFor(type)}: ${row.title}`;
      recipients.push({
        userId,
        email,
        type,
        title,
        body: comment ? comment.body : title,
      });
    }
    await this.inbox.notify(
      ctx.tx,
      {
        tenantId: ctx.tenant.id,
        schemaName: ctx.tenant.schemaName,
      } as TenantContext,
      { eventId: event.id, link: `/tasks/${row.taskKey}`, recipients },
    );
  }

  /** Neither the task nor its project is kept from anyone in the company. */
  private async isOpenToAll(
    ctx: EventHandlerContext,
    row: typeof task.$inferSelect,
  ) {
    if (row.restricted) return false;
    const [project] = await ctx.tx
      .select({ visibility: taskProject.visibility })
      .from(taskProject)
      .where(eq(taskProject.id, row.projectId));
    return project?.visibility !== 'private';
  }
}

function subjectFor(type: string): string {
  if (type === 'tasks.mentioned') return 'You were mentioned';
  if (type === TASK_EVENTS.created) return 'New task';
  if (type === TASK_EVENTS.commented) return 'New comment';
  if (type === TASK_EVENTS.due) return 'Due soon';
  if (type === TASK_EVENTS.reminder) return 'Your reminder';
  if (type === TASK_EVENTS.approvalRequested)
    return 'Waiting for your approval';
  if (type === TASK_EVENTS.approvalDecided) return 'Approval decided';
  return 'Task updated';
}
