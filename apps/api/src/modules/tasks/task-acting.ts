import { TASKS_FEATURE_KEY } from '@boilerplate/contracts';
import { permits } from '../../core/approvals';
import type { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import type { MemberAccessService } from '../../core/tenants/member-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { isGuest } from './domain/access';

/** A member as they stand now, for work done on their behalf; null when they may no longer do it. */
export async function actingAs(
  services: { features: FeatureFlagsService; access: MemberAccessService },
  tenant: { id: string; schemaName: string },
  userId: string,
  permission: string,
): Promise<TenantContext | null> {
  if (!(await services.features.isEnabled(tenant.id, TASKS_FEATURE_KEY)))
    return null;
  const member = await services.access.resolve(tenant.id, userId);
  if (!member) return null;
  const caller = {
    tenantId: tenant.id,
    schemaName: tenant.schemaName,
    userId,
    role: member.role,
    roleKey: member.roleKey,
    permissions: member.permissions,
    isSuperAdmin: member.isSuperAdmin,
  } as TenantContext;
  return !isGuest(caller) && permits(caller, permission) ? caller : null;
}
