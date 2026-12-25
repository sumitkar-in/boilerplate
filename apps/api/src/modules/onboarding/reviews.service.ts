import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AuditLogService } from '../../core/common/audit-log.service';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import {
  DocumentsService,
  IdentifiersService,
  type SetIdentifierDto,
} from '../people';
import type { ReviewDto } from './dto/onboarding.dto';
import { onbDocumentReview, onbIdentifierRequest } from './entities/onboarding';

const requestList: ListQueryConfig = {
  fields: {
    status: onbIdentifierRequest.status,
    requestedAt: onbIdentifierRequest.requestedAt,
  },
  searchFields: [],
  defaultSort: { field: 'requestedAt', direction: 'desc' },
};

/** HR's checks on what a person sent in: documents, and bank or ID numbers. */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly documents: DocumentsService,
    private readonly identifiers: IdentifiersService,
    private readonly audit: AuditLogService,
  ) {}

  /** With `uploadedBy`, only that person's uploads: HR's own files stay out of self-service. */
  async documentsOf(
    tenant: TenantContext,
    employeeId: string,
    uploadedBy?: string,
  ) {
    const all = await this.documents.list(tenant, employeeId);
    const files = uploadedBy
      ? all.filter((f) => f.uploadedBy === uploadedBy)
      : all;
    const reviews = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbDocumentReview)
        .where(eq(onbDocumentReview.employeeId, employeeId)),
    );
    const by = new Map(reviews.map((r) => [r.documentId, r]));
    return files.map((f) => ({
      id: f.id,
      title: f.title,
      category: f.category,
      fileName: f.fileName,
      decision: by.get(f.id)?.decision ?? null,
      reason: by.get(f.id)?.reason ?? '',
    }));
  }

  async reviewDocument(
    tenant: TenantContext,
    employeeId: string,
    documentId: string,
    dto: ReviewDto,
  ) {
    const files = await this.documents.list(tenant, employeeId);
    const file = files.find((f) => f.id === documentId);
    assertFound(file, 'Document');
    if (file!.uploadedBy === tenant.userId)
      throw new ForbiddenException('Somebody else has to check your upload');
    const values = {
      decision: dto.decision,
      reason: dto.reason ?? '',
      reviewedBy: tenant.userId,
      reviewedAt: new Date(),
    };
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(onbDocumentReview)
        .values({ documentId, employeeId, ...values })
        .onConflictDoUpdate({
          target: onbDocumentReview.documentId,
          set: values,
        }),
    );
    return { documentId, decision: dto.decision };
  }

  /** Holds a self-entered number until it is approved. A newer one replaces the one waiting. */
  async request(
    tenant: TenantContext,
    employeeId: string,
    dto: SetIdentifierDto,
  ) {
    const { sealed, masked } = await this.identifiers.prepare(
      tenant,
      employeeId,
      dto,
    );
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // A new row, so what a reviewer has open can never change under them.
        await tx
          .update(onbIdentifierRequest)
          .set({ status: 'superseded' })
          .where(
            and(
              eq(onbIdentifierRequest.employeeId, employeeId),
              eq(onbIdentifierRequest.kind, dto.kind),
              eq(onbIdentifierRequest.status, 'pending'),
            ),
          );
        return tx
          .insert(onbIdentifierRequest)
          .values({
            employeeId,
            kind: dto.kind,
            value: sealed,
            masked,
            requestedBy: tenant.userId,
          })
          .returning({ id: onbIdentifierRequest.id });
      }),
    );
    return { id: row.id, kind: dto.kind, value: masked, status: 'pending' };
  }

  /** One employee's requests, or everything waiting. Values stay sealed. */
  async requests(
    tenant: TenantContext,
    query: ListQueryDto,
    employeeId?: string,
  ) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, onbIdentifierRequest, query, requestList, [
        employeeId
          ? eq(onbIdentifierRequest.employeeId, employeeId)
          : eq(onbIdentifierRequest.status, 'pending'),
      ]),
    );
    return this.employees.named(tenant, {
      ...page,
      rows: page.rows.map(
        ({ value: _value, requestedBy: _by, decidedBy: _d, ...row }) => row,
      ),
    });
  }

  private async waiting(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbIdentifierRequest)
        .where(eq(onbIdentifierRequest.id, id)),
    );
    assertFound(row, 'Request');
    if (row.requestedBy === tenant.userId)
      throw new ForbiddenException('Somebody else has to approve your change');
    if (row.status !== 'pending')
      throw new ConflictException(`This request is ${row.status}`);
    return row;
  }

  /** The number in full, for the person checking it against a document. Audited. */
  async reveal(tenant: TenantContext, id: string) {
    const row = await this.waiting(tenant, id);
    await this.audit.logDurably({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'onboarding.identifier.reveal',
      entity: 'onb_identifier_requests',
      entityId: id,
      metadata: { employeeId: row.employeeId, kind: row.kind },
    });
    return {
      value: this.identifiers.open(tenant, row.employeeId, row.kind, row.value),
    };
  }

  async decide(tenant: TenantContext, id: string, dto: ReviewDto) {
    const found = await this.waiting(tenant, id);
    let status: string = dto.decision;
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Claims the row: a second decision or a newer request finds nothing.
        const [claimed] = await tx
          .update(onbIdentifierRequest)
          .set({
            status: dto.decision,
            reason: dto.reason ?? '',
            decidedBy: tenant.userId,
            decidedAt: new Date(),
          })
          .where(
            and(
              eq(onbIdentifierRequest.id, id),
              eq(onbIdentifierRequest.status, 'pending'),
            ),
          )
          .returning();
        if (!claimed)
          throw new ConflictException('This request has already moved on');
        // A failure here rolls the claim back.
        if (dto.decision !== 'approved') return;
        const saved = await this.identifiers.set(tenant, found.employeeId, {
          kind: found.kind as SetIdentifierDto['kind'],
          value: this.identifiers.open(
            tenant,
            found.employeeId,
            found.kind,
            found.value,
          ),
        });
        // People holds a replacement of bank details for a second person.
        if (!saved.pending) return;
        status = 'forwarded';
        await tx
          .update(onbIdentifierRequest)
          .set({ status })
          .where(eq(onbIdentifierRequest.id, id));
      }),
    );
    return { id, status };
  }
}
