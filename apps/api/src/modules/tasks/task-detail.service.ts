import { TASK_REACTIONS } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { taskApproval } from './entities/task-approval';
import { Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  or,
  type SQL,
  getTableColumns,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { taskActivity } from './entities/task-activity';
import { taskAttachment, taskLink, taskTimeLog } from './entities/task-collab';
import { taskComment, taskCommentReaction } from './entities/task-comment';
import { taskCustomField } from './entities/task-custom-field';
import { task } from './entities/task';
import { taskStatus } from './entities/task-status';
import { accessLevel, isGuest, type AccessLevel } from './domain/access';
import { taskProject } from './entities/task-project';
import { projectRole } from './project-roles';
import { requireTask } from './task-lookups';
import { taskChecklistItem } from './entities/task-checklist-item';
import { visibleTasks } from './task-visibility';
import { TaskPeopleService } from './task-people.service';

/** Assembles everything the task page shows. */
@Injectable()
export class TaskDetailService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly people: TaskPeopleService,
    private readonly approvals: ApprovalsService,
  ) {}

  findById(tenant: TenantContext, id: string) {
    return this.find(tenant, eq(task.id, id));
  }

  findByKey(tenant: TenantContext, taskKey: string) {
    return this.find(tenant, eq(task.taskKey, taskKey.toUpperCase()));
  }

  private find(tenant: TenantContext, where: SQL) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      // Before the task: were the move made in between, the old status would come back with nothing left waiting.
      const [waiting] = await db
        .select(getTableColumns(taskApproval))
        .from(taskApproval)
        .innerJoin(task, eq(task.id, taskApproval.taskId))
        .where(and(where, eq(taskApproval.state, 'pending')));
      const [found] = await db.select().from(task).where(where).limit(1);
      if (!found) throw new NotFoundException('Task not found');
      await requireTask(db, tenant, found.id);
      const seen = visibleTasks(tenant);
      // One client per tenant scope, so the queries run one after another.
      const comments = await db
        .select()
        .from(taskComment)
        .where(eq(taskComment.taskId, found.id))
        .orderBy(asc(taskComment.createdAt));
      const reacted = comments.length
        ? await db
            .select()
            .from(taskCommentReaction)
            .where(
              inArray(
                taskCommentReaction.commentId,
                comments.map((c) => c.id),
              ),
            )
        : [];
      const reactionsOn = (commentId: string) =>
        TASK_REACTIONS.map((kind) => {
          const rows = reacted.filter(
            (r) => r.commentId === commentId && r.kind === kind,
          );
          return {
            kind,
            count: rows.length,
            mine: rows.some((r) => r.userId === tenant.userId),
          };
        }).filter((r) => r.count);
      const activity = await db
        .select()
        .from(taskActivity)
        .where(eq(taskActivity.taskId, found.id))
        .orderBy(asc(taskActivity.createdAt));
      const timeLogs = await db
        .select()
        .from(taskTimeLog)
        .where(eq(taskTimeLog.taskId, found.id))
        .orderBy(desc(taskTimeLog.spentOn));
      const names = await this.people.userNames(
        [
          ...comments.map((c) => c.authorUserId),
          ...activity.map((a) => a.actorUserId),
          ...timeLogs.map((t) => t.userId),
        ],
        db,
      );
      const nameOf = (id: string | null) => (id && names.get(id)) || null;
      const attachments = await db
        .select({
          id: taskAttachment.id,
          fileName: taskAttachment.fileName,
          contentType: taskAttachment.contentType,
          sizeBytes: taskAttachment.sizeBytes,
          createdAt: taskAttachment.createdAt,
        })
        .from(taskAttachment)
        .where(eq(taskAttachment.taskId, found.id))
        .orderBy(asc(taskAttachment.createdAt));
      const checklist = await db
        .select()
        .from(taskChecklistItem)
        .where(eq(taskChecklistItem.taskId, found.id))
        .orderBy(asc(taskChecklistItem.createdAt));
      const [status] = await db
        .select({ name: taskStatus.name })
        .from(taskStatus)
        .where(
          and(
            eq(taskStatus.projectId, found.projectId),
            eq(taskStatus.key, found.status),
          ),
        );
      // What the caller may do here; seen only through another project means to view.
      const access = await this.access(db, tenant, found.projectId);
      const guest = isGuest(tenant);
      return {
        ...found,
        pendingApproval: waiting && {
          requestId: waiting.approvalRequestId,
          toStatus: waiting.toStatus,
          canDecide:
            waiting.requestedBy !== tenant.userId &&
            (await this.approvals.assignedTo(
              db,
              waiting.approvalRequestId!,
              tenant.userId,
            )),
        },
        statusName: status?.name ?? found.status,
        access,
        checklist,
        currentUserId: tenant.userId,
        comments: comments.map((c) => ({
          ...c,
          authorName: nameOf(c.authorUserId),
          reactions: reactionsOn(c.id),
        })),
        // Who did what and how long it took stays inside the company.
        activity: (guest ? [] : activity).map((a) => ({
          ...a,
          actorName: nameOf(a.actorUserId),
        })),
        timeLogs: (guest ? [] : timeLogs).map((t) => ({
          ...t,
          userName: nameOf(t.userId),
        })),
        attachments,
        links: await this.links(db, found.id, seen),
        subtasks: await db
          .select(summaryColumns)
          .from(task)
          .where(and(eq(task.parentId, found.id), seen))
          .orderBy(asc(task.createdAt)),
        customFieldDefinitions: await db
          .select()
          .from(taskCustomField)
          .where(eq(taskCustomField.projectId, found.projectId))
          .orderBy(asc(taskCustomField.createdAt)),
      };
    });
  }

  private async access(
    db: NodePgDatabase,
    tenant: TenantContext,
    projectId: string,
  ): Promise<AccessLevel> {
    const [project] = await db
      .select({ visibility: taskProject.visibility })
      .from(taskProject)
      .where(eq(taskProject.id, projectId));
    const role = await projectRole(db, projectId, tenant.userId);
    const level = accessLevel(project.visibility, role, tenant);
    return level === 'none' ? 'view' : level;
  }

  private async links(db: NodePgDatabase, taskId: string, seen?: SQL) {
    const links = await db
      .select()
      .from(taskLink)
      .where(
        or(
          eq(taskLink.sourceTaskId, taskId),
          eq(taskLink.targetTaskId, taskId),
        ),
      );
    if (!links.length) return [];
    const others = await db
      .select(summaryColumns)
      .from(task)
      .where(
        and(
          inArray(
            task.id,
            links.map((l) =>
              l.sourceTaskId === taskId ? l.targetTaskId : l.sourceTaskId,
            ),
          ),
          seen,
        ),
      );
    const byId = new Map(others.map((row) => [row.id, row]));
    const visible = links.filter((l) =>
      byId.has(l.sourceTaskId === taskId ? l.targetTaskId : l.sourceTaskId),
    );
    return visible.map((link) => {
      const outgoing = link.sourceTaskId === taskId;
      return {
        id: link.id,
        type: link.type,
        direction: outgoing ? ('out' as const) : ('in' as const),
        task: byId.get(outgoing ? link.targetTaskId : link.sourceTaskId)!,
      };
    });
  }
}

const summaryColumns = {
  id: task.id,
  taskKey: task.taskKey,
  title: task.title,
  status: task.status,
};
