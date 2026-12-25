import {
  CanActivate,
  ForbiddenException,
  SetMetadata,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { EXTERNAL_GUEST_ROLE } from '@boilerplate/contracts';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PERMISSIONS_KEY } from '../../common/decorators/permissions.decorator';
import { GUEST_ACCESS_KEY } from '../../common/decorators/guest-access.decorator';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { REQUIRE_FEATURE_KEY } from '../../common/decorators/require-feature.decorator';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { ApiKeysService } from '../api-keys.service';

export const EnrollmentRoute = () => SetMetadata('mfa-enrollment-route', true);
export const FactorManagement = () => SetMetadata('mfa-management', true);

/**
 * Global default guard (registered as APP_GUARD in auth.module.ts) — every
 * route requires a valid access token unless marked @Public(). Token
 * verification and AsyncLocalStorage setup already happened in
 * AuthContextMiddleware (has to happen there, not in a guard — see its
 * docblock). Apply current enrollment policy before checking module permissions.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly apiKeys: ApiKeysService,
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<
      Request & {
        user?: {
          enrollmentOnly?: boolean;
          roleKey?: string;
          sessionType?: string;
          apiKeyId?: string;
        };
      }
    >();
    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (request.user.apiKeyId)
      return this.admitKey(context, request.user.apiKeyId);
    if (
      request.user.enrollmentOnly &&
      !this.reflector.get<boolean>('mfa-enrollment-route', context.getHandler())
    )
      throw new ForbiddenException('Complete two-factor enrollment first');
    // Deny by default, so a route added later is closed to guests until someone decides otherwise.
    if (
      request.user.roleKey === EXTERNAL_GUEST_ROLE &&
      !this.reflector.getAllAndOverride<boolean>(GUEST_ACCESS_KEY, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      throw new ForbiddenException('Guests cannot use this');
    if (
      request.user.sessionType === 'impersonation' &&
      this.reflector.get<boolean>('mfa-management', context.getHandler())
    )
      throw new ForbiddenException(
        'Impersonation cannot manage authentication factors',
      );
    return true;
  }

  /**
   * Deny by default (ADR 0127): a key reaches only a feature module's route that names a permission and no role.
   * Core routes (sign-in, sessions, members, settings, keys) are not feature modules.
   */
  private async admitKey(context: ExecutionContext, apiKeyId: string) {
    const targets = [context.getHandler(), context.getClass()];
    const declared = (key: string) => {
      const value = this.reflector.getAllAndOverride<unknown>(key, targets);
      return Array.isArray(value) ? value.length > 0 : !!value;
    };
    if (
      !declared(REQUIRE_FEATURE_KEY) ||
      !declared(PERMISSIONS_KEY) ||
      declared(ROLES_KEY)
    )
      throw new ForbiddenException('API keys cannot use this route');
    await this.apiKeys.countRequest(apiKeyId);
    return true;
  }
}
