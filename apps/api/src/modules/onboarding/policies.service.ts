import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { PolicyDto } from './dto/onboarding.dto';
import { onbAcknowledgement, onbPolicy } from './entities/onboarding';

const policyList: ListQueryConfig = {
  fields: {
    title: onbPolicy.title,
    kind: onbPolicy.kind,
    status: onbPolicy.status,
    createdAt: onbPolicy.createdAt,
  },
  searchFields: ['title'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

const acceptanceList: ListQueryConfig = {
  fields: { acceptedAt: onbAcknowledgement.acceptedAt },
  searchFields: [],
  defaultSort: { field: 'acceptedAt', direction: 'desc' },
};

/** The handbook and policies. A published text never changes: a correction is a new version. */
@Injectable()
export class PoliciesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
  ) {}

  list(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, onbPolicy, query, policyList),
    );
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

  /** Publishing a new version retires the one before it, in the same step. */
  publish(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [draft] = await tx
          .select()
          .from(onbPolicy)
          .where(and(eq(onbPolicy.id, id), eq(onbPolicy.status, 'draft')))
          .for('update');
        if (!draft)
          throw new ConflictException('Only a draft can be published');
        await tx
          .update(onbPolicy)
          .set({ status: 'retired' })
          .where(
            and(
              eq(onbPolicy.policyKey, draft.policyKey),
              eq(onbPolicy.status, 'published'),
            ),
          );
        const [row] = await tx
          .update(onbPolicy)
          .set({ status: 'published', publishedAt: new Date() })
          .where(eq(onbPolicy.id, id))
          .returning();
        return row;
      }),
    );
  }

  /** A draft of the next version; the current one stays in force until that is published. */
  revise(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [old] = await db
        .select()
        .from(onbPolicy)
        .where(and(eq(onbPolicy.id, id), eq(onbPolicy.status, 'published')));
      if (!old)
        throw new ConflictException('Only a published text can be revised');
      // A second draft of the same text breaks a unique index, answered as 409.
      const [next] = await db
        .insert(onbPolicy)
        .values({
          policyKey: old.policyKey,
          kind: old.kind,
          title: old.title,
          body: old.body,
          version: old.version + 1,
        })
        .returning();
      return next;
    });
  }

  async acknowledgements(
    tenant: TenantContext,
    policyId: string,
    query: ListQueryDto,
  ) {
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, onbAcknowledgement, query, acceptanceList, [
        eq(onbAcknowledgement.policyId, policyId),
      ]),
    );
    return this.employees.named(tenant, page);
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
