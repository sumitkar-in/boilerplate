import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, count, desc, eq, isNull, type SQL } from 'drizzle-orm';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { loginEvents, users } from '../database/schema/core-schema';
import { clientInfo } from './client-info';

export type LoginOutcome =
  'success' | 'bad_password' | 'bad_code' | 'no_access';

@Injectable()
export class LoginHistoryService {
  private readonly logger = new Logger(LoginHistoryService.name);

  constructor(@Inject(CORE_DB) private readonly db: CoreDb) {}

  /** Never fails a sign-in: a record that cannot be written is logged and dropped. */
  async record(
    userId: string,
    tenantId: string | null,
    outcome: LoginOutcome,
  ): Promise<void> {
    try {
      await this.db
        .insert(loginEvents)
        .values({ userId, tenantId, outcome, ...clientInfo() });
    } catch (e) {
      this.logger.error(`Sign-in not recorded: ${(e as Error).message}`);
    }
  }

  /** Newest first, of one tenant (or the platform); `userId` limits it to one person. */
  async list(
    tenantId: string | null,
    userId: string | undefined,
    limit: number,
    offset: number,
  ) {
    const where: SQL | undefined = and(
      tenantId
        ? eq(loginEvents.tenantId, tenantId)
        : isNull(loginEvents.tenantId),
      userId ? eq(loginEvents.userId, userId) : undefined,
    );
    const rows = await this.db
      .select({
        id: loginEvents.id,
        email: users.email,
        outcome: loginEvents.outcome,
        ip: loginEvents.ip,
        userAgent: loginEvents.userAgent,
        createdAt: loginEvents.createdAt,
      })
      .from(loginEvents)
      .innerJoin(users, eq(users.id, loginEvents.userId))
      .where(where)
      .orderBy(desc(loginEvents.createdAt))
      .limit(limit)
      .offset(offset);
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(loginEvents)
      .where(where);
    return { rows, total, limit, offset };
  }
}
