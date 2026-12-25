import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditLogService } from '../audit-log.service';
import { getTenantContext } from '../../tenants/tenant-context';
import type { Request } from 'express';

/**
 * Intercepts all state-mutating HTTP requests (POST, PUT, PATCH, DELETE)
 * and records them to the AuditLogService for SOC 2 compliance.
 * Runs after authentication and authorization, so req.user is populated.
 */
const USER_AGENT_MAX = 200;

/** The thing a route works on: its static path segments up to the first parameter, `accounting/vouchers` for `/accounting/vouchers/:id/reverse`. */
export function entityOf(path: string): string | undefined {
  const parts = path
    .split('/')
    .filter(Boolean)
    .filter((p, i) => !(i < 2 && (p === 'api' || /^v\d+$/.test(p))));
  const end = parts.findIndex((p) => p.startsWith(':'));
  const own = (end === -1 ? parts : parts.slice(0, end)).slice(0, 2);
  return own.length > 0 ? own.join('/') : undefined;
}

/** The record's id from the route, when there is one. */
export function entityIdOf(params: unknown): string | undefined {
  const named = params as Record<string, unknown> | undefined;
  // Routes about one person often name them by `employeeId` alone.
  const id = named?.id ?? named?.employeeId;
  return typeof id === 'string' ? id : undefined;
}

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(private readonly auditLogService: AuditLogService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const req = ctx.getRequest<
      Request & { user?: { id?: string; tenantId?: string } }
    >();
    const method = req.method.toUpperCase();

    // Only log mutations (ignoring GET/OPTIONS/HEAD)
    if (['GET', 'OPTIONS', 'HEAD'].includes(method)) {
      return next.handle();
    }

    return next.handle().pipe(
      tap({
        next: () => this.logAction(req, 'success'),
        error: (err: unknown) =>
          this.logAction(
            req,
            `error: ${err instanceof Error ? err.message : String(err)}`,
          ),
      }),
    );
  }

  private logAction(
    req: Request & {
      user?: { id?: string; tenantId?: string };
      route?: { path?: string };
    },
    status: string,
  ) {
    // The signed-in person and tenant come from the request's tenant context (set by the auth middleware);
    // `req.user` is not populated on this stack, so relying on it alone left every write unrecorded.
    let tenantId: string | null = req.user?.tenantId || null;
    let userId: string | undefined = req.user?.id;
    try {
      const tc = getTenantContext();
      tenantId = tc.tenantId;
      userId = userId ?? tc.userId;
    } catch {
      // No tenant context: a public route or a platform request.
    }
    // Nobody to attribute it to (e.g. the public login route; the auth service logs sign-ins itself).
    if (!userId) return;

    // Only the names of the fields that were sent are kept, never their values: request bodies carry
    // passwords, tokens and personal data, and the trail must not become a second copy of them.
    const fields =
      req.body && typeof req.body === 'object'
        ? Object.keys(req.body as Record<string, unknown>)
        : [];

    const route = req.route as { path?: string } | undefined;
    const action = `${req.method} ${route?.path || req.path}`;

    // Background: the request has already finished, so a slow or failing store never delays or fails it.
    // `logDurably` retries and reports a final failure itself.
    void this.auditLogService.logDurably({
      tenantId,
      userId,
      action,
      entity: entityOf(route?.path || req.path),
      entityId: entityIdOf(req.params),
      outcome: status === 'success' ? 'success' : 'error',
      metadata: {
        status,
        ip: req.ip,
        userAgent: req.get('user-agent')?.slice(0, USER_AGENT_MAX),
        requestId: req.id,
        fields,
      },
    });
  }
}
