import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { tenantMemberships } from '../database/schema/core-schema';
import type { TenantContext } from '../tenants/tenant-context';
import type { ApproverRule, Context } from './domain/chain';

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

export type DepartmentResolver = (
  db: NodePgDatabase,
  tenant: ApprovalTenant,
  userId: string,
) => Promise<string | null>;

/**
 * Turns an approver rule into logins. Core resolves users and roles; modules that know the organisation
 * register the rest in `onModuleInit`, so core imports no module.
 */
@Injectable()
export class ApproversService {
  private readonly resolvers = new Map<
    ApproverRule['type'],
    ApproverResolver
  >();

  private departmentOf?: DepartmentResolver;

  /** Lets chains pick by the requester's department; registered by the module that knows it. */
  registerDepartment(resolver: DepartmentResolver) {
    this.departmentOf = resolver;
  }

  /** The submitter's context, with the department filled in unless the module gave one. */
  async context(
    db: NodePgDatabase,
    tenant: ApprovalTenant,
    userId: string,
    given: Context,
  ): Promise<Context> {
    // Some background jobs build a context without the feature list; they get no department rather than fail.
    if (
      given.departmentId !== undefined ||
      !this.departmentOf ||
      !tenant.enabledFeatures
    )
      return given;
    return {
      ...given,
      departmentId: await this.departmentOf(db, tenant, userId),
    };
  }

  register(type: ApproverRule['type'], resolver: ApproverResolver) {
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
    // A project's managers are found from the project, not from anyone's reporting line.
    if (!resolver || (!subjectEmployeeId && rule.type !== 'project_managers'))
      return [];
    return resolver(db, tenant, subjectEmployeeId ?? '', rule);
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
