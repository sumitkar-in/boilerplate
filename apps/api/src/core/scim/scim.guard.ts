import {
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import {
  SCIM_TOKEN_PREFIX,
  ScimTokenService,
  type ScimCaller,
} from './scim-token.service';

export type ScimHttpRequest = Request & { scim?: ScimCaller };

/** Identifies the company by its token, then counts calls against it: providers share addresses. */
@Injectable()
export class ScimGuard extends ThrottlerGuard {
  @Inject(ScimTokenService)
  private readonly tokens!: ScimTokenService;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ScimHttpRequest>();
    const token = req.header('authorization')?.replace(/^Bearer /i, '');
    req.scim = token?.startsWith(SCIM_TOKEN_PREFIX)
      ? await this.tokens.authenticate(token)
      : undefined;
    // Refused calls are counted too, against the address.
    await super.canActivate(context);
    if (!req.scim) throw new UnauthorizedException('Invalid token');
    return true;
  }

  /** One allowance for the company, whichever address of the directory is called. */
  protected generateKey(
    _: ExecutionContext,
    tracker: string,
    name: string,
  ): string {
    return `scim:${name}:${tracker}`;
  }

  protected getTracker(req: ScimHttpRequest): Promise<string> {
    return Promise.resolve(req.scim?.tenantId ?? req.ip ?? '');
  }
}
