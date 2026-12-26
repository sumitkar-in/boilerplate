import { assertFound } from '../../core/common/crud/crud.helpers';
import { assertDayOpen } from './time-lock';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  TASK_EVENTS,
  TASK_REACTIONS,
  type TaskReaction,
  TASK_LIMITS,
} from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, or } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { unique } from './domain/assignees';
import { reaches } from './domain/task-rules';
import type {
  TaskCommentDto,
  TaskLinkDto,
  TaskTimeLogDto,
} from './dto/collab.dto';
import { taskActivity } from './entities/task-activity';
import { taskAttachment, taskLink, taskTimeLog } from './entities/task-collab';
import { taskComment, taskCommentReaction } from './entities/task-comment';
import { isGuest } from './domain/access';
import { requireTask } from './task-lookups';

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export interface UploadedTaskFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class TaskCollabService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly storage: StorageService,
  ) {}

  addComment(tenant: TenantContext, taskId: string, dto: TaskCommentDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await requireTask(tx, tenant, taskId, 'comment');
        // Mentioning would let an outsider pick who gets mail.
        if (isGuest(tenant) && dto.mentionIds?.length)
          throw new BadRequestException('Guests cannot mention people');
        const parent = dto.parentId
          ? await this.comment(tx, taskId, dto.parentId)
          : null;
        const [comment] = await tx
          .insert(taskComment)
          .values({
            taskId,
            authorUserId: tenant.userId,
            body: dto.body,
            // A reply to a reply joins the same thread.
            parentId: parent ? (parent.parentId ?? parent.id) : null,
            mentionIds: unique(dto.mentionIds ?? []),
          })
          .returning();
        await tx.insert(taskActivity).values({
          taskId,
          actorUserId: tenant.userId,
          action: 'commented',
          message: 'Added a comment',
          metadata: { commentId: comment.id },
        });
        await this.events.publish(tx, {
          type: TASK_EVENTS.commented,
          payload: { taskId, commentId: comment.id },
          actorId: tenant.userId,
        });
        return comment;
      }),
    );
  }

  updateComment(
    tenant: TenantContext,
    taskId: string,
    commentId: string,
    dto: TaskCommentDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'comment');
      if (isGuest(tenant) && dto?.mentionIds?.length)
        throw new BadRequestException('Guests cannot mention people');
      const own = await this.ownComment(db, tenant, taskId, commentId);
      const [row] = await db
        .update(taskComment)
        .set({
          body: dto.body,
          mentionIds: unique(dto.mentionIds ?? own.mentionIds),
          updatedAt: new Date(),
        })
        .where(eq(taskComment.id, commentId))
        .returning();
      return row;
    });
  }

  removeComment(tenant: TenantContext, taskId: string, commentId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'comment');
      await this.ownComment(db, tenant, taskId, commentId);
      await db.delete(taskComment).where(eq(taskComment.id, commentId));
      return { ok: true as const };
    });
  }

  react(
    tenant: TenantContext,
    taskId: string,
    commentId: string,
    kind: string,
    on: boolean,
  ) {
    if (!(TASK_REACTIONS as readonly string[]).includes(kind))
      throw new BadRequestException('There is no such reaction');
    const reaction = {
      commentId,
      userId: tenant.userId,
      kind: kind as TaskReaction,
    };
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'comment');
      await this.comment(db, taskId, commentId);
      if (on)
        await db
          .insert(taskCommentReaction)
          .values(reaction)
          .onConflictDoNothing();
      else
        await db
          .delete(taskCommentReaction)
          .where(
            and(
              eq(taskCommentReaction.commentId, commentId),
              eq(taskCommentReaction.userId, tenant.userId),
              eq(taskCommentReaction.kind, reaction.kind),
            ),
          );
      return { ok: true as const };
    });
  }

  private async comment(db: NodePgDatabase, taskId: string, id: string) {
    const [row] = await db
      .select()
      .from(taskComment)
      .where(and(eq(taskComment.id, id), eq(taskComment.taskId, taskId)));
    return assertFound(row, 'Comment');
  }

  addLink(tenant: TenantContext, sourceId: string, dto: TaskLinkDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, sourceId, 'edit');
      await requireTask(db, tenant, dto.targetTaskId);
      if (sourceId === dto.targetTaskId)
        throw new BadRequestException('A task cannot link to itself');
      if (dto.type === 'blocks') {
        const links = await db
          .select()
          .from(taskLink)
          .where(eq(taskLink.type, 'blocks'));
        const blockedBy = (id: string) =>
          links
            .filter((link) => link.sourceTaskId === id)
            .map((link) => link.targetTaskId);
        if (reaches(dto.targetTaskId, sourceId, blockedBy))
          throw new ConflictException('This link would create a blocking loop');
      }
      const [row] = await db
        .insert(taskLink)
        .values({
          sourceTaskId: sourceId,
          targetTaskId: dto.targetTaskId,
          type: dto.type,
        })
        .returning();
      return row;
    });
  }

  removeLink(tenant: TenantContext, taskId: string, linkId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const [row] = await db
        .delete(taskLink)
        .where(
          and(
            eq(taskLink.id, linkId),
            or(
              eq(taskLink.sourceTaskId, taskId),
              eq(taskLink.targetTaskId, taskId),
            ),
          ),
        )
        .returning({ id: taskLink.id });
      if (!row) throw new NotFoundException('Task link not found');
      return { ok: true as const };
    });
  }

  addTimeLog(tenant: TenantContext, taskId: string, dto: TaskTimeLogDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      const spentOn = dto.spentOn.slice(0, 10);
      return db.transaction(async (tx) => {
        await assertDayOpen(tx, tenant.userId, spentOn);
        const [row] = await tx
          .insert(taskTimeLog)
          .values({
            taskId,
            userId: tenant.userId,
            minutes: dto.minutes,
            note: dto.note ?? '',
            billable: dto.billable ?? false,
            spentOn,
          })
          .returning();
        return row;
      });
    });
  }

  removeTimeLog(tenant: TenantContext, taskId: string, logId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireTask(db, tenant, taskId, 'edit');
      return db.transaction(async (tx) => {
        const [row] = await tx
          .delete(taskTimeLog)
          .where(
            and(
              eq(taskTimeLog.id, logId),
              eq(taskTimeLog.taskId, taskId),
              eq(taskTimeLog.userId, tenant.userId),
            ),
          )
          .returning({ spentOn: taskTimeLog.spentOn });
        if (!row) throw new NotFoundException('Time log not found');
        // Thrown after the delete, which the rollback undoes.
        await assertDayOpen(tx, tenant.userId, row.spentOn);
        return { ok: true as const };
      });
    });
  }

  async addAttachment(
    tenant: TenantContext,
    taskId: string,
    file: UploadedTaskFile | undefined,
  ) {
    if (!file) throw new BadRequestException('A file is required');
    if (file.size > TASK_LIMITS.attachmentBytes)
      throw new BadRequestException('File is too large');
    if (!ALLOWED_TYPES.has(file.mimetype))
      throw new BadRequestException('This file type is not allowed');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      requireTask(db, tenant, taskId, 'edit'),
    );
    const fileName = file.originalname.replace(/[^\w. ()-]+/g, '_').slice(-200);
    // The storage path never contains the user's file name.
    const { key } = await this.storage.uploadFile({
      tenantId: tenant.tenantId,
      path: `tasks/${taskId}/${randomUUID()}`,
      content: file.buffer,
      contentType: file.mimetype,
    });
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(taskAttachment)
        .values({
          taskId,
          fileName,
          contentType: file.mimetype,
          sizeBytes: file.size,
          storageKey: key,
          uploadedBy: tenant.userId,
        })
        .returning();
      const { storageKey: _hidden, ...safe } = row;
      return safe;
    });
  }

  async download(tenant: TenantContext, taskId: string, attachmentId: string) {
    const row = await this.attachment(tenant, taskId, attachmentId, 'view');
    const { buffer } = await this.storage.getFileBuffer(row.storageKey);
    return { buffer, fileName: row.fileName, contentType: row.contentType };
  }

  async removeAttachment(
    tenant: TenantContext,
    taskId: string,
    attachmentId: string,
  ) {
    const row = await this.attachment(tenant, taskId, attachmentId, 'edit');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(taskAttachment).where(eq(taskAttachment.id, row.id)),
    );
    await this.storage.deleteFile(row.storageKey);
    return { ok: true as const };
  }

  private async attachment(
    tenant: TenantContext,
    taskId: string,
    attachmentId: string,
    need: 'view' | 'edit',
  ) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      requireTask(db, tenant, taskId, need),
    );
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(taskAttachment)
        .where(
          and(
            eq(taskAttachment.id, attachmentId),
            eq(taskAttachment.taskId, taskId),
          ),
        )
        .limit(1),
    );
    if (!row) throw new NotFoundException('Attachment not found');
    return row;
  }

  private async ownComment(
    db: NodePgDatabase,
    tenant: TenantContext,
    taskId: string,
    commentId: string,
  ) {
    const [row] = await db
      .select()
      .from(taskComment)
      .where(and(eq(taskComment.id, commentId), eq(taskComment.taskId, taskId)))
      .limit(1);
    if (!row) throw new NotFoundException('Comment not found');
    if (row.authorUserId !== tenant.userId)
      throw new ForbiddenException('Only the author can change a comment');
    return row;
  }
}
