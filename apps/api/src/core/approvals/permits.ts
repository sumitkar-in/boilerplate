import type { TenantContext } from '../tenants/tenant-context';

/** Whether the caller holds a permission, counting `*` and the module's wildcard. */
export const permits = (tenant: TenantContext, permission: string): boolean =>
  [permission, '*', `${permission.split(':')[0]}:*`].some((p) =>
    tenant.permissions.has(p),
  );
