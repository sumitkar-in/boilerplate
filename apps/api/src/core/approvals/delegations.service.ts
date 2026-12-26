import { BadRequestException, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { assertFound } from '../common/crud/crud.helpers';
import { AuditLogService } from '../common/audit-log.service';
import { tenantMemberships, users } from '../database/schema/core-schema';
import { TenantDbService } from '../database/tenant-db.service';
import type { TenantContext } from '../tenants/tenant-context';
import { approvalDelegation } from './approvals.schema';
import type { DelegationDto } from './dto/delegation.dto';

/** A person hands their own approvals to a colleague for a while. Nobody can set it up for somebody else. */
@Injectable()
export class DelegationsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  /** Those the caller gave and those given to the caller, newest first. */
  list(tenant: TenantContext) {
    const me = tenant.userId;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select()
        .from(approvalDelegation)
        .where(
          or(
            eq(approvalDelegation.fromUser, me),
            eq(approvalDelegation.toUser, me),
          ),
        )
        .orderBy(desc(approvalDelegation.startsAt));
      const ids = [...new Set(rows.flatMap((r) => [r.fromUser, r.toUser]))];
      const people = ids.length
        ? await db
            .select({ id: users.id, email: users.email })
            .from(users)
            .where(inArray(users.id, ids))
        : [];
      const email = new Map(people.map((p) => [p.id, p.email]));
      return rows.map((r) => ({
        ...r,
        fromEmail: email.get(r.fromUser),
        toEmail: email.get(r.toUser),
        mine: r.fromUser === me,
      }));
    });
  }

  async create(tenant: TenantContext, dto: DelegationDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt || endsAt <= new Date())
      throw new BadRequestException('The end must be after the start and now');
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [member] = await db
        .select({ id: users.id })
        .from(tenantMemberships)
        .innerJoin(users, eq(users.id, tenantMemberships.userId))
        .where(
          and(
            eq(tenantMemberships.tenantId, tenant.tenantId),
            eq(tenantMemberships.status, 'active'),
            sql`lower(${users.email}) = lower(${dto.toEmail})`,
          ),
        );
      if (!member || member.id === tenant.userId)
        throw new BadRequestException('Choose another active member');
      const [created] = await db
        .insert(approvalDelegation)
        .values({
          fromUser: tenant.userId,
          toUser: member.id,
          startsAt,
          endsAt,
        })
        .returning();
      return created;
    });
    await this.record(tenant, 'create', row.id, row.toUser);
    return row;
  }

  async revoke(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(approvalDelegation)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(approvalDelegation.id, id),
            eq(approvalDelegation.fromUser, tenant.userId),
            isNull(approvalDelegation.revokedAt),
          ),
        )
        .returning(),
    );
    assertFound(row, 'Delegation');
    await this.record(tenant, 'revoke', row.id, row.toUser);
    return row;
  }

  private record(
    tenant: TenantContext,
    what: string,
    delegationId: string,
    toUserId: string,
  ) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `approvals.delegation.${what}`,
      metadata: { delegationId, toUserId },
    });
  }
}
