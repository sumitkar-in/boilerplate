import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { hasPermission } from '../../../core/rbac/permissions';
import type { TenantContext } from '../../../core/tenants/tenant-context';

/** The JSON-safe slice of a tenant context a job carries. */
export interface JobTenant {
  tenantId: string;
  tenantSlug: string;
  schemaName: string;
  userId: string;
  /** Whether the user who queued the job may see every branch. */
  allBranches?: boolean;
  /** What the tenant had switched on when the job was queued. */
  features?: string[];
}

export const toJobTenant = (t: TenantContext): JobTenant => ({
  tenantId: t.tenantId,
  tenantSlug: t.tenantSlug,
  schemaName: t.schemaName,
  userId: t.userId,
  allBranches: hasPermission(t.permissions, ORG_BRANCH_ACCESS_BYPASS),
  features: [...(t.enabledFeatures ?? [])],
});

/** Back in the worker: branch limits apply as they would in the request that queued the job. */
export const fromJobTenant = (t: JobTenant): TenantContext =>
  ({
    ...t,
    permissions: new Set(t.allBranches ? [ORG_BRANCH_ACCESS_BYPASS] : []),
    enabledFeatures: new Set(t.features ?? []),
  }) as unknown as TenantContext;
