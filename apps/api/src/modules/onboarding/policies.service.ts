import { ConflictException, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { PolicyDto } from './dto/onboarding.dto';
import { onbAcknowledgement, onbPolicy } from './entities/onboarding';

/** The handbook and policies. A published text never changes: a correction is a new version. */
@Injectable()
export class PoliciesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  async list(tenant: TenantContext) {
    return {
      rows: await this.tenantDb.withTenantDb(tenant, (db) =>
        db.select().from(onbPolicy).orderBy(desc(onbPolicy.createdAt)),
      ),
    };
  }

  async create(tenant: TenantContext, dto: PolicyDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(onbPolicy).values(dto).returning(),
    );
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: PolicyDto) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(onbPolicy)
        .set(dto)
        .where(and(eq(onbPolicy.id, id), eq(onbPolicy.status, 'draft')))
        .returning(),
    );
    if (!row) throw new ConflictException('Only a draft can be edited');
    return row;
  }

  async publish(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(onbPolicy)
        .set({ status: 'published', publishedAt: new Date() })
        .where(and(eq(onbPolicy.id, id), eq(onbPolicy.status, 'draft')))
        .returning(),
    );
    if (!row) throw new ConflictException('Only a draft can be published');
    return row;
  }

  /** A draft copy with the next version number; the old one retires when it is published. */
  revise(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [old] = await tx
          .update(onbPolicy)
          .set({ status: 'retired' })
          .where(and(eq(onbPolicy.id, id), eq(onbPolicy.status, 'published')))
          .returning();
        if (!old)
          throw new ConflictException('Only a published text can be revised');
        const [next] = await tx
          .insert(onbPolicy)
          .values({
            kind: old.kind,
            title: old.title,
            body: old.body,
            version: old.version + 1,
          })
          .returning();
        return next;
      }),
    );
  }

  async acknowledgements(tenant: TenantContext, policyId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(onbAcknowledgement)
        .where(eq(onbAcknowledgement.policyId, policyId))
        .orderBy(desc(onbAcknowledgement.acceptedAt)),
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

  /** Published texts, each marked with whether this person has accepted it. */
  forEmployee(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const published = await db
        .select()
        .from(onbPolicy)
        .where(eq(onbPolicy.status, 'published'));
      const mine = await db
        .select()
        .from(onbAcknowledgement)
        .where(eq(onbAcknowledgement.employeeId, employeeId));
      const at = new Map(mine.map((a) => [a.policyId, a.acceptedAt]));
      return published.map((p) => ({ ...p, acceptedAt: at.get(p.id) ?? null }));
    });
  }

  async acknowledge(
    tenant: TenantContext,
    policyId: string,
    employeeId: string,
    name: string,
    ip: string | undefined,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [policy] = await db
        .select()
        .from(onbPolicy)
        .where(
          and(eq(onbPolicy.id, policyId), eq(onbPolicy.status, 'published')),
        );
      assertFound(policy, 'Policy');
      await db
        .insert(onbAcknowledgement)
        .values({ policyId, employeeId, acceptedName: name, acceptedIp: ip })
        .onConflictDoNothing();
      return { policyId };
    });
  }
}
