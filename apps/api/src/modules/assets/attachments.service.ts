import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { AssetAttachmentKind } from '@boilerplate/contracts';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assetsAsset } from './entities/asset';
import { assetsAttachment } from './entities/attachment';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_DOCS_TOTAL_BYTES = 5 * 1024 * 1024; // 5 MB combined
const MAX_DOC_COUNT = 5;
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly storage: StorageService,
  ) {}

  list(tenant: TenantContext, assetId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: assetsAttachment.id,
          assetId: assetsAttachment.assetId,
          kind: assetsAttachment.kind,
          fileName: assetsAttachment.fileName,
          mimeType: assetsAttachment.mimeType,
          sizeBytes: assetsAttachment.sizeBytes,
          uploadedBy: assetsAttachment.uploadedBy,
          createdAt: assetsAttachment.createdAt,
        })
        .from(assetsAttachment)
        .where(eq(assetsAttachment.assetId, assetId))
        .orderBy(desc(assetsAttachment.createdAt)),
    );
  }

  async upload(
    tenant: TenantContext,
    assetId: string,
    kind: AssetAttachmentKind,
    file: UploadedFileLike | undefined,
  ) {
    if (!file) throw new BadRequestException('File is required');
    if (file.size <= 0) throw new BadRequestException('File cannot be empty');

    if (kind === 'image') {
      if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
        throw new BadRequestException(
          'Asset image must be JPEG, PNG, or WebP',
        );
      }
      if (file.size > MAX_IMAGE_BYTES) {
        throw new BadRequestException('Asset image must be 2 MB or smaller');
      }
    } else {
      if (file.mimetype !== 'application/pdf') {
        throw new BadRequestException('Attachments must be PDF files only');
      }
      if (file.size > MAX_DOCS_TOTAL_BYTES) {
        throw new BadRequestException(
          'PDF attachments must not exceed 5 MB total',
        );
      }
    }

    const safeName = file.originalname
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const storagePath = `assets/${assetId}/${randomUUID()}-${safeName}`;

    // Verify asset exists and check caps before uploading to object storage
    const previousImageKey = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const [asset] = await db
          .select({ id: assetsAsset.id })
          .from(assetsAsset)
          .where(
            and(eq(assetsAsset.id, assetId), isNull(assetsAsset.deletedAt)),
          );
        assertFound(asset, 'Asset');

        if (kind === 'image') {
          const [existing] = await db
            .select({ storageKey: assetsAttachment.storageKey })
            .from(assetsAttachment)
            .where(
              and(
                eq(assetsAttachment.assetId, assetId),
                eq(assetsAttachment.kind, 'image'),
              ),
            );
          return existing?.storageKey ?? null;
        }

        const docs = await db
          .select({ sizeBytes: assetsAttachment.sizeBytes })
          .from(assetsAttachment)
          .where(
            and(
              eq(assetsAttachment.assetId, assetId),
              eq(assetsAttachment.kind, 'document'),
            ),
          );
        if (docs.length >= MAX_DOC_COUNT) {
          throw new ConflictException(
            `Maximum ${MAX_DOC_COUNT} PDF attachments allowed per asset`,
          );
        }
        const totalBytes = docs.reduce((sum, d) => sum + d.sizeBytes, 0);
        if (totalBytes + file.size > MAX_DOCS_TOTAL_BYTES) {
          throw new ConflictException(
            'Total PDF attachments size cannot exceed 5 MB',
          );
        }
        return null;
      },
    );

    const { key } = await this.storage.uploadFile({
      tenantId: tenant.tenantId,
      path: storagePath,
      content: file.buffer,
      contentType: file.mimetype,
    });

    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (kind === 'image') {
          await tx
            .delete(assetsAttachment)
            .where(
              and(
                eq(assetsAttachment.assetId, assetId),
                eq(assetsAttachment.kind, 'image'),
              ),
            );
        }
        const [inserted] = await tx
          .insert(assetsAttachment)
          .values({
            assetId,
            kind,
            fileName: file.originalname.slice(0, 255),
            mimeType: file.mimetype,
            sizeBytes: file.size,
            storageKey: key,
            uploadedBy: tenant.userId,
          })
          .returning({
            id: assetsAttachment.id,
            assetId: assetsAttachment.assetId,
            kind: assetsAttachment.kind,
            fileName: assetsAttachment.fileName,
            mimeType: assetsAttachment.mimeType,
            sizeBytes: assetsAttachment.sizeBytes,
            uploadedBy: assetsAttachment.uploadedBy,
            createdAt: assetsAttachment.createdAt,
          });
        return inserted;
      }),
    );

    if (previousImageKey) {
      await this.storage.deleteFile(previousImageKey).catch(() => undefined);
    }
    return row;
  }

  async download(tenant: TenantContext, assetId: string, attachmentId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(assetsAttachment)
        .where(
          and(
            eq(assetsAttachment.id, attachmentId),
            eq(assetsAttachment.assetId, assetId),
          ),
        ),
    );
    const found = assertFound(row, 'Attachment');
    const { buffer } = await this.storage.getFileBuffer(found.storageKey);
    return {
      fileName: found.fileName,
      mimeType: found.mimeType,
      buffer,
    };
  }

  async remove(tenant: TenantContext, assetId: string, attachmentId: string) {
    const [deleted] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(assetsAttachment)
        .where(
          and(
            eq(assetsAttachment.id, attachmentId),
            eq(assetsAttachment.assetId, assetId),
          ),
        )
        .returning({ storageKey: assetsAttachment.storageKey }),
    );
    const found = assertFound(deleted, 'Attachment');
    await this.storage.deleteFile(found.storageKey).catch(() => undefined);
    return { ok: true };
  }
}
