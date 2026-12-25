import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { EXTERNAL_GUEST_ROLE } from '@boilerplate/contracts';
import { GUEST_ACCESS_KEY } from '../decorators/guest-access.decorator';
import { hasPermission } from '../../rbac/permissions';
import { getTenantContext } from '../../tenants/tenant-context';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const tenant = getTenantContext();
    // A guest holds no permissions; a route marked for guests stands in for them.
    if (
      tenant.roleKey === EXTERNAL_GUEST_ROLE &&
      this.reflector.getAllAndOverride<boolean>(GUEST_ACCESS_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const allowed = required.every((permission) =>
      hasPermission(tenant.permissions, permission),
    );
    if (!allowed) {
      throw new ForbiddenException(
        `Requires permission(s): ${required.join(', ')}`,
      );
    }
    return true;
  }
}
