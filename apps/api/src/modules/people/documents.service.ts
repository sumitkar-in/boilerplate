import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  lte,
  or,
  type SQL,
} from 'drizzle-orm';
import { HR_DOCUMENT_MIME_TYPES } from '@boilerplate/contracts';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { StorageService } from '../../core/storage/storage.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { matchesSignature } from './domain/file-signature';
import type { UploadDocumentDto } from './dto/document.dto';
import { hrDocument } from './entities/hr-document';
import { PeopleSettingsService } from './people-settings.service';

export type UploadedDocument = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

// The storage key is internal and never leaves the server.
const { storageKey: _key, ...publicColumns } = getTableColumns(hrDocument);
const BYTES_PER_MB = 1024 * 1024;

@Injectable()
export class DocumentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly storage: StorageService,
    private readonly employees: EmployeesService,
    private readonly settings: PeopleSettingsService,
    private readonly audit: AuditLogService,
  ) {}

  async list(tenant: TenantContext, employeeId: string) {
    await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select(publicColumns)
        .from(hrDocument)
        .where(eq(hrDocument.employeeId, employeeId))
        .orderBy(desc(hrDocument.createdAt)),
    );
  }

  expiring(tenant: TenantContext, by: string, only: string[] | null = null) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select(publicColumns)
        .from(hrDocument)
        .where(
          and(
            lte(hrDocument.expiresOn, by),
            only ? inArray(hrDocument.employeeId, only) : undefined,
          ),
        )
        .orderBy(asc(hrDocument.expiresOn)),
    );
  }

  async upload(
    tenant: TenantContext,
    employeeId: string,
    dto: UploadDocumentDto,
    file: UploadedDocument | undefined,
  ) {
    await this.employees.findOne(tenant, employeeId);
    await this.assertAcceptable(tenant, file);
    const safeName = file!.originalname
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-120);
    const { key } = await this.storage.uploadFile({
      tenantId: tenant.tenantId,
      path: `people/${employeeId}/${randomUUID()}-${safeName}`,
      content: file!.buffer,
      contentType: file!.mimetype,
    });
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrDocument)
        .values({
          ...dto,
          employeeId,
          fileName: safeName,
          mimeType: file!.mimetype,
          sizeBytes: file!.size,
          storageKey: key,
          uploadedBy: tenant.userId,
        })
        .returning(publicColumns),
    );
    return row;
  }

  /** What the employee may see of their own file: their uploads and what HR shared. */
  listOwn(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select(publicColumns)
        .from(hrDocument)
        .where(
          and(eq(hrDocument.employeeId, employeeId), this.visibleTo(tenant)),
        )
        .orderBy(desc(hrDocument.createdAt)),
    );
  }

  async share(
    tenant: TenantContext,
    employeeId: string,
    id: string,
    shared: boolean,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrDocument)
        .set({ sharedWithEmployee: shared })
        .where(this.owned(employeeId, id))
        .returning(publicColumns),
    );
    return assertFound(row, 'Document');
  }

  downloadOwn(tenant: TenantContext, employeeId: string, id: string) {
    return this.download(tenant, employeeId, id, this.visibleTo(tenant));
  }

  private visibleTo(tenant: TenantContext) {
    return or(
      eq(hrDocument.sharedWithEmployee, true),
      eq(hrDocument.uploadedBy, tenant.userId),
    );
  }

  async download(
    tenant: TenantContext,
    employeeId: string,
    id: string,
    only?: SQL,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrDocument)
        .where(and(this.owned(employeeId, id), only)),
    );
    const found = assertFound(row, 'Document');
    const { buffer } = await this.storage.getFileBuffer(found.storageKey);
    await this.audit.logDurably({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'people.document.download',
      entity: 'hr_employee_documents',
      entityId: id,
      metadata: { employeeId },
    });
    return { buffer, fileName: found.fileName, mimeType: found.mimeType };
  }

  async remove(tenant: TenantContext, employeeId: string, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(hrDocument)
        .where(this.owned(employeeId, id))
        .returning({ storageKey: hrDocument.storageKey }),
    );
    const found = assertFound(row, 'Document');
    await this.storage.deleteFile(found.storageKey).catch(() => undefined);
    return { ok: true };
  }

  /** Deleting by hand: a file behind a tax claim is removed only where the claim is. */
  async removeByHand(tenant: TenantContext, employeeId: string, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrDocument).where(this.owned(employeeId, id)),
    );
    if (assertFound(row, 'Document').category === 'tax_proof')
      throw new BadRequestException(
        'A tax proof is removed from the declaration it supports',
      );
    return this.remove(tenant, employeeId, id);
  }

  private owned(employeeId: string, id: string) {
    return and(eq(hrDocument.id, id), eq(hrDocument.employeeId, employeeId));
  }

  private async assertAcceptable(
    tenant: TenantContext,
    file: UploadedDocument | undefined,
  ) {
    if (!file?.size) throw new BadRequestException('Choose a file to upload');
    const allowed: readonly string[] = HR_DOCUMENT_MIME_TYPES;
    if (
      !allowed.includes(file.mimetype) ||
      !matchesSignature(file.mimetype, file.buffer)
    )
      throw new BadRequestException('Upload a PDF, JPEG, PNG or WebP file');
    const { documentMaxMb } = await this.settings.get(tenant);
    if (file.size > documentMaxMb * BYTES_PER_MB)
      throw new BadRequestException(
        `The file must be ${documentMaxMb} MB or smaller`,
      );
  }
}
