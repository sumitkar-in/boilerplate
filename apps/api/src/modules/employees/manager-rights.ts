import type { TenantContext } from '../../core/tenants/tenant-context';

const RIGHTS = ['*', 'tenant:members:update'];

export const canAssignManagers = (tenant: TenantContext) =>
  RIGHTS.some((permission) => tenant.permissions.has(permission));
