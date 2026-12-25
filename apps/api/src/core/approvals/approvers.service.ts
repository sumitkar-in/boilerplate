import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { ApproverType } from '@boilerplate/contracts';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { tenantMemberships } from '../database/schema/core-schema';
import type { TenantContext } from '../tenants/tenant-context';
import type { ApproverRule } from './domain/chain';

export type ApprovalTenant = Pick<
  TenantContext,
  'tenantId' | 'tenantSlug' | 'schemaName' | 'enabledFeatures'
>;

export type ApproverResolver = (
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

  constructor(@Inject(CORE_DB) private readonly db: CoreDb) {}

  register(type: ApproverType, resolver: ApproverResolver) {
    this.resolvers.set(type, resolver);
  }

  async resolve(
    tenant: ApprovalTenant,
    rule: ApproverRule,
    subjectEmployeeId: string | null,
  ): Promise<string[]> {
    if (rule.type === 'user') return rule.userId ? [rule.userId] : [];
    if (rule.type === 'role') return this.withRole(tenant, rule.roleKey);
    const resolver = this.resolvers.get(rule.type);
    if (!resolver || !subjectEmployeeId) return [];
    return resolver(tenant, subjectEmployeeId, rule);
  }

  private async withRole(tenant: ApprovalTenant, roleKey?: string) {
    if (!roleKey) return [];
    const rows = await this.db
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
