import { Injectable } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { DEFAULT_ROLE_PERMISSIONS } from '../rbac/permissions';
import { MembershipsService } from './memberships.service';
import type { TenantRole } from './tenant-context';
import { TenantRolesService } from './tenant-roles.service';

export type MemberAccess = {
  email: string;
  role: TenantRole;
  roleKey: string;
  permissions: Set<string>;
  isSuperAdmin: boolean;
  twoFactorEnabled: boolean;
};

/**
 * What a person may do in a tenant right now. The one place this is worked out, for requests, API keys and
 * jobs that act for somebody.
 */
@Injectable()
export class MemberAccessService {
  constructor(
    private readonly users: UsersService,
    private readonly memberships: MembershipsService,
    private readonly roles: TenantRolesService,
  ) {}

  /** Nothing when the account is off or is not an active member. A super admin has owner access everywhere. */
  async resolve(
    tenantId: string,
    userId: string,
  ): Promise<MemberAccess | undefined> {
    const user = await this.users.findById(userId);
    if (!user?.isActive) return undefined;
    const base = {
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
      twoFactorEnabled: user.twoFactorEnabled,
    };
    if (user.isSuperAdmin)
      return {
        ...base,
        role: 'owner',
        roleKey: 'owner',
        permissions: new Set(DEFAULT_ROLE_PERMISSIONS.owner),
      };
    const membership = await this.memberships.getMembership(tenantId, userId);
    if (!membership || membership.status !== 'active') return undefined;
    return {
      ...base,
      role: membership.role,
      roleKey: membership.roleKey,
      permissions: new Set(
        await this.roles.getRolePermissions(tenantId, membership.roleKey),
      ),
    };
  }
}
