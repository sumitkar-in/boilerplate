import {
  CanActivate,
  ForbiddenException,
  SetMetadata,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';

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
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<
        Request & { user?: { enrollmentOnly?: boolean; sessionType?: string } }
      >();
    if (!request.user) {
      throw new UnauthorizedException('Authentication required');
    }
    if (
      request.user.enrollmentOnly &&
      !this.reflector.get<boolean>('mfa-enrollment-route', context.getHandler())
    )
      throw new ForbiddenException('Complete two-factor enrollment first');
    if (
      request.user.sessionType === 'impersonation' &&
      this.reflector.get<boolean>('mfa-management', context.getHandler())
    )
      throw new ForbiddenException(
        'Impersonation cannot manage authentication factors',
      );
    return true;
  }
}
