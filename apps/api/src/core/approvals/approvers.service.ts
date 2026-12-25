import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ApproverType } from '@boilerplate/contracts';
import { tenantMemberships } from '../database/schema/core-schema';
import type { TenantContext } from '../tenants/tenant-context';
import type { ApproverRule } from './domain/chain';

export type ApprovalTenant = Pick<
  TenantContext,
  'tenantId' | 'tenantSlug' | 'schemaName' | 'enabledFeatures'
>;

/** Resolvers read through the caller's connection: taking a second one inside a transaction can deadlock. */
export type ApproverResolver = (
  db: NodePgDatabase,
  tenant: ApprovalTenant,
  subjectEmployeeId: string,
  rule: ApproverRule,
) => Promise<string[]>;

/**
 * Turns an approver rule into logins. Core resolves users and roles; modules that know the organisation
 * register the rest in `onModuleInit`, so core imports no module.
 */
@Injectable()
export class ApproversService {
  private readonly resolvers = new Map<ApproverType, ApproverResolver>();

  register(type: ApproverType, resolver: ApproverResolver) {
    this.resolvers.set(type, resolver);
  }

  async resolve(
    db: NodePgDatabase,
    tenant: ApprovalTenant,
    rule: ApproverRule,
    subjectEmployeeId: string | null,
  ): Promise<string[]> {
    if (rule.type === 'user') return rule.userId ? [rule.userId] : [];
    if (rule.type === 'role') return this.withRole(db, tenant, rule.roleKey);
    const resolver = this.resolvers.get(rule.type);
    if (!resolver || !subjectEmployeeId) return [];
    return resolver(db, tenant, subjectEmployeeId, rule);
  }

  private async withRole(
    db: NodePgDatabase,
    tenant: ApprovalTenant,
    roleKey?: string,
  ) {
    if (!roleKey) return [];
    const rows = await db
      .select({ userId: tenantMemberships.userId })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, tenant.tenantId),
          eq(tenantMemberships.roleKey, roleKey),
          eq(tenantMemberships.status, 'active'),
        ),
      );
    return rows.map((r) => r.userId);
  }
}
