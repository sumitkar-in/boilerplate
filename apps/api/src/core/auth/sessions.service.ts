import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, gt, inArray, isNull, ne, type SQL } from 'drizzle-orm';
import { AuditLogService } from '../common/audit-log.service';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { refreshTokens } from '../database/schema/core-schema';
import type { TenantContext } from '../tenants/tenant-context';

/** A person's signed-in sessions (refresh-token families) in the workspace they are in. */
@Injectable()
export class SessionsService {
  constructor(
    @Inject(CORE_DB) private readonly db: CoreDb,
    private readonly audit: AuditLogService,
  ) {}

  /** One live token per family; rotation revokes the older ones. */
  private live(ctx: TenantContext): SQL | undefined {
    return and(
      eq(refreshTokens.userId, ctx.userId),
      ctx.tenantId
        ? eq(refreshTokens.tenantId, ctx.tenantId)
        : isNull(refreshTokens.tenantId),
      isNull(refreshTokens.revokedAt),
      gt(refreshTokens.expiresAt, new Date()),
    );
  }

  async list(ctx: TenantContext) {
    const rows = await this.db
      .select()
      .from(refreshTokens)
      .where(this.live(ctx))
      .orderBy(desc(refreshTokens.createdAt));
    const families = rows.map((r) => r.familyId);
    const history = families.length
      ? await this.db
          .select({
            familyId: refreshTokens.familyId,
            createdAt: refreshTokens.createdAt,
          })
          .from(refreshTokens)
          .where(inArray(refreshTokens.familyId, families))
          .orderBy(desc(refreshTokens.createdAt))
      : [];
    // Newest first, so the last one written for a family is its sign-in time.
    const started = new Map(history.map((h) => [h.familyId, h.createdAt]));
    return rows.map((r) => ({
      id: r.familyId,
      ip: r.ip,
      userAgent: r.userAgent,
      signedInAt: started.get(r.familyId) ?? r.createdAt,
      lastUsedAt: r.createdAt,
      expiresAt: r.expiresAt,
      current: r.familyId === ctx.sessionId,
      support: r.impersonatedBy !== null,
    }));
  }

  async revoke(ctx: TenantContext, familyId: string) {
    this.assertOwn(ctx);
    const ended = await this.end(
      and(this.live(ctx), eq(refreshTokens.familyId, familyId)),
    );
    if (!ended) throw new NotFoundException('Session not found');
    await this.record(ctx, 'auth.session_revoked', ended);
    return { ended };
  }

  async revokeOthers(ctx: TenantContext) {
    this.assertOwn(ctx);
    if (!ctx.sessionId)
      throw new BadRequestException(
        'Sign in again to end your other sessions from here',
      );
    const ended = await this.end(
      and(this.live(ctx), ne(refreshTokens.familyId, ctx.sessionId)),
    );
    if (ended) await this.record(ctx, 'auth.sessions_revoked', ended);
    return { ended };
  }

  /** Support staff looking around as someone else must not sign that person out. */
  private assertOwn(ctx: TenantContext): void {
    if (ctx.sessionType === 'impersonation')
      throw new ForbiddenException('Not available while impersonating');
  }

  private async end(where: SQL | undefined): Promise<number> {
    const ended = await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(where)
      .returning({ id: refreshTokens.id });
    return ended.length;
  }

  private record(ctx: TenantContext, action: string, ended: number) {
    return this.audit.log({
      tenantId: ctx.tenantId || null,
      userId: ctx.userId,
      action,
      metadata: { ended },
    });
  }
}
