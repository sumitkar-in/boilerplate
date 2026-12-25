import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AttachmentSubject } from '@boilerplate/contracts';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { attachmentsConfig, type AttachmentsConfig } from '../../core/config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, type BranchScope } from '../../core/org';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { scopeCondition } from './branch-scope';
import { attachmentName, sniffAttachment } from './domain/attachment';
import { acAttachment } from './entities/attachment';
import { acVoucher } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';
import { isEditable } from './voucher-drafts.service';

export interface UploadedDocument {
  originalname: string;
  size: number;
  buffer: Buffer;
}

type Row = typeof acAttachment.$inferSelect;

/** The storage key stays on the server: files are read only through the download route. */
const toApi = ({ storageKey: _key, ...row }: Row) => row;

/** Supporting documents. Whoever can see the voucher or draft can see its files, and nobody else. */
@Injectable()
export class AccountingAttachmentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly storage: StorageService,
    private readonly access: BranchAccessService,
    @Inject(attachmentsConfig.KEY) private readonly config: AttachmentsConfig,
  ) {}

  /** A voucher posted from a draft also shows the draft's files. */
  async list(tenant: TenantContext, type: AttachmentSubject, id: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.subject(db, type, id, scope);
      const own = and(
        eq(acAttachment.subjectType, type),
        eq(acAttachment.subjectId, id),
      );
      const fromDraft =
        type === 'voucher'
          ? and(
              eq(acAttachment.subjectType, 'voucher-draft'),
              inArray(
                acAttachment.subjectId,
                db
                  .select({ id: acVoucherDraft.id })
                  .from(acVoucherDraft)
                  .where(eq(acVoucherDraft.voucherId, id)),
              ),
            )
          : undefined;
      const rows = await db
        .select()
        .from(acAttachment)
        .where(or(own, fromDraft))
        .orderBy(asc(acAttachment.createdAt));
      return rows.map(toApi);
    });
  }

  async upload(
    tenant: TenantContext,
    type: AttachmentSubject,
    id: string,
    file: UploadedDocument | undefined,
  ) {
    if (!file?.size) throw new BadRequestException('Choose a file');
    const mimeType = sniffAttachment(file.buffer);
    if (!mimeType)
      throw new BadRequestException(
        'Only PDF, PNG and JPEG files are accepted',
      );
    const scope = await this.access.scope(tenant);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      this.assertRoom(db, type, id, scope),
    );
    const { key } = await this.storage.uploadFile({
      tenantId: tenant.tenantId,
      path: `accounting/${type}/${id}/${randomUUID()}`,
      content: file.buffer,
      contentType: mimeType,
    });
    try {
      return await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction(async (tx) => {
          // Two uploads at once must not both pass the count.
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-att:' || ${id}))`,
          );
          await this.assertRoom(tx, type, id, scope);
          const [row] = await tx
            .insert(acAttachment)
            .values({
              subjectType: type,
              subjectId: id,
              fileName: attachmentName(file.originalname),
              mimeType,
              sizeBytes: file.size,
              storageKey: key,
              uploadedBy: tenant.userId,
            })
            .returning();
          return toApi(row);
        }),
      );
    } catch (e) {
      await this.storage.deleteFile(key);
      throw e;
    }
  }

  async download(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const found = await this.find(db, id);
      await this.subject(db, found.subjectType, found.subjectId, scope);
      return found;
    });
    const { buffer } = await this.storage.getFileBuffer(row.storageKey);
    return { fileName: row.fileName, mimeType: row.mimeType, buffer };
  }

  /** Only from a draft that can still be edited, by the person who added it or who drafted it. */
  async remove(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    const key = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const row = await this.find(tx, id);
        const subject = await this.subject(
          tx,
          row.subjectType,
          row.subjectId,
          scope,
        );
        if (!subject.status || !isEditable(subject.status))
          throw new ConflictException(
            'This document is part of the record and cannot be removed',
          );
        if (![row.uploadedBy, subject.createdBy].includes(tenant.userId))
          throw new ConflictException(
            'Only the person who added or drafted it may remove it',
          );
        await tx.delete(acAttachment).where(eq(acAttachment.id, id));
        return row.storageKey;
      }),
    );
    await this.storage.deleteFile(key);
    return { id };
  }

  private async find(db: NodePgDatabase, id: string) {
    const [row] = await db
      .select()
      .from(acAttachment)
      .where(eq(acAttachment.id, id));
    return assertFound(row, 'Attachment');
  }

  /** The record a file belongs to, within the caller's branches, locked against status changes. */
  private async subject(
    db: NodePgDatabase,
    type: AttachmentSubject,
    id: string,
    scope: BranchScope,
  ) {
    if (type === 'voucher') {
      const [voucher] = await db
        .select({ id: acVoucher.id })
        .from(acVoucher)
        .where(
          and(eq(acVoucher.id, id), scopeCondition(acVoucher.branchId, scope)),
        );
      assertFound(voucher, 'Voucher');
      return { status: undefined, createdBy: undefined };
    }
    const [draft] = await db
      .select({
        status: acVoucherDraft.status,
        createdBy: acVoucherDraft.createdBy,
      })
      .from(acVoucherDraft)
      .where(
        and(
          eq(acVoucherDraft.id, id),
          scopeCondition(acVoucherDraft.branchId, scope),
        ),
      )
      .for('share');
    return assertFound(draft, 'Voucher draft');
  }

  private async assertRoom(
    db: NodePgDatabase,
    type: AttachmentSubject,
    id: string,
    scope: BranchScope,
  ) {
    const subject = await this.subject(db, type, id, scope);
    if (subject.status === 'cancelled')
      throw new ConflictException('A cancelled draft takes no documents');
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(acAttachment)
      .where(
        and(eq(acAttachment.subjectType, type), eq(acAttachment.subjectId, id)),
      );
    if (n >= this.config.maxPerRecord)
      throw new ConflictException(
        `At most ${this.config.maxPerRecord} documents per record`,
      );
  }
}
