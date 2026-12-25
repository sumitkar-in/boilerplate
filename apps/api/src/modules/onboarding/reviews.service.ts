import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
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

/** HR's checks on what a person sent in: documents, and bank or ID numbers. */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly documents: DocumentsService,
    private readonly identifiers: IdentifiersService,
  ) {}

  async documentsOf(tenant: TenantContext, employeeId: string) {
    const files = await this.documents.list(tenant, employeeId);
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
    const values = {
      value: sealed,
      requestedBy: tenant.userId,
      requestedAt: new Date(),
    };
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const open = and(
          eq(onbIdentifierRequest.employeeId, employeeId),
          eq(onbIdentifierRequest.kind, dto.kind),
          eq(onbIdentifierRequest.status, 'pending'),
        );
        const [waiting] = await tx
          .update(onbIdentifierRequest)
          .set(values)
          .where(open)
          .returning();
        if (!waiting)
          await tx
            .insert(onbIdentifierRequest)
            .values({ employeeId, kind: dto.kind, ...values });
      }),
    );
    return { kind: dto.kind, value: masked, status: 'pending' };
  }

  /** Requests without their values, which stay sealed until approval. */
  async requests(tenant: TenantContext, employeeId?: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: onbIdentifierRequest.id,
          employeeId: onbIdentifierRequest.employeeId,
          kind: onbIdentifierRequest.kind,
          status: onbIdentifierRequest.status,
          requestedAt: onbIdentifierRequest.requestedAt,
        })
        .from(onbIdentifierRequest)
        .where(
          employeeId
            ? eq(onbIdentifierRequest.employeeId, employeeId)
            : eq(onbIdentifierRequest.status, 'pending'),
        )
        .orderBy(desc(onbIdentifierRequest.requestedAt)),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return {
      rows: rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
    };
  }

  async decide(tenant: TenantContext, id: string, dto: ReviewDto) {
    const [waiting] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbIdentifierRequest)
        .where(eq(onbIdentifierRequest.id, id)),
    );
    assertFound(waiting, 'Request');
    if (waiting.requestedBy === tenant.userId)
      throw new ForbiddenException('Somebody else has to approve your change');
    if (waiting.status !== 'pending')
      throw new ConflictException(`This request is ${waiting.status}`);
    if (dto.decision === 'approved')
      await this.identifiers.set(tenant, waiting.employeeId, {
        kind: waiting.kind as SetIdentifierDto['kind'],
        value: this.identifiers.open(
          tenant,
          waiting.employeeId,
          waiting.kind,
          waiting.value,
        ),
      });
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(onbIdentifierRequest)
        .set({
          status: dto.decision,
          decidedBy: tenant.userId,
          decidedAt: new Date(),
        })
        .where(eq(onbIdentifierRequest.id, id)),
    );
    return { id, status: dto.decision };
  }
}
