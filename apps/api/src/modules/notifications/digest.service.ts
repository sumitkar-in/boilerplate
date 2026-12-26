import type { DigestFrequency } from '@boilerplate/contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { and, desc, eq, gte, isNull, ne, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { notificationConfig } from '../../core/config/notification.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { MemberAccessService } from '../../core/tenants/member-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantsService } from '../../core/tenants/tenants.service';
import { isDue, wallClock } from './domain/digest-due';
import { digest } from './entities/digest';
import { inbox } from './entities/inbox';
import { NotificationsService } from './notifications.service';

/** Whether a person may still be shown what a notification points at. */
export type AccessCheck = (
  db: NodePgDatabase,
  tenantId: string,
  userId: string,
  link: string,
) => Promise<boolean>;

const DAY = 86_400_000;

/** A summary by email of what is still unread, for those who asked for one. */
@Injectable()
export class DigestService {
  private readonly logger = new Logger(DigestService.name);
  private readonly checks = new Map<string, AccessCheck>();

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tenants: TenantsService,
    private readonly access: MemberAccessService,
    private readonly notifications: NotificationsService,
    @Inject(notificationConfig.KEY)
    private readonly config: ConfigType<typeof notificationConfig>,
  ) {}

  /** A module says how its own notifications are checked, keyed by the type's prefix. */
  registerCheck(prefix: string, check: AccessCheck) {
    this.checks.set(prefix, check);
  }

  async frequency(tenant: TenantContext, userId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(digest).where(eq(digest.userId, userId)),
    );
    return { frequency: (row?.frequency ?? 'off') as DigestFrequency };
  }

  async setFrequency(
    tenant: TenantContext,
    userId: string,
    frequency: DigestFrequency,
  ) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (frequency === 'off')
        await db.delete(digest).where(eq(digest.userId, userId));
      else
        await db
          .insert(digest)
          .values({ userId, frequency })
          .onConflictDoUpdate({ target: digest.userId, set: { frequency } });
    });
    return { frequency };
  }

  /** Send whatever is due for one company. One person's failure does not stop the others. */
  async run(tenant: TenantContext, at = new Date()): Promise<number> {
    const settings = await this.tenants.getSettings(tenant.tenantId);
    const now = wallClock(at, settings?.settings.general.timezone);
    const people = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(digest),
    );
    let sent = 0;
    let failed = 0;
    for (const person of people) {
      if (person.lastPeriod === now.date) continue;
      if (!isDue(person.frequency, now, this.config)) continue;
      try {
        if (await this.send(tenant, person, now.date, at)) sent++;
      } catch (err) {
        failed++;
        this.logger.error(
          `A digest failed in tenant ${tenant.tenantId}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      }
    }
    if (failed) throw new Error(`${failed} digests failed`);
    return sent;
  }

  private async send(
    tenant: TenantContext,
    person: typeof digest.$inferSelect,
    period: string,
    at: Date,
  ): Promise<boolean> {
    const mine = eq(digest.userId, person.userId);
    // Claimed first, so two runs cannot both send. Committed before mailing, which takes its own connection.
    const claimed = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(digest)
        .set({ lastPeriod: period, lastSentAt: at })
        .where(
          and(
            mine,
            or(isNull(digest.lastPeriod), ne(digest.lastPeriod, period)),
          ),
        )
        .returning({ userId: digest.userId }),
    );
    if (!claimed.length) return false;
    try {
      const member = await this.access.resolve(tenant.tenantId, person.userId);
      if (!member) return false;
      const lines = await this.tenantDb.withTenantDb(tenant, (db) =>
        this.lines(db, tenant, person, at),
      );
      if (!lines.length) return false;
      const shown = lines.slice(0, this.config.digestMaxItems);
      if (lines.length > shown.length)
        shown.push(`And ${lines.length - shown.length} more.`);
      await this.notifications.sendEmail(
        tenant,
        member.email,
        `Your ${person.frequency} summary: ${lines.length} unread`,
        shown.join('\n'),
      );
      return true;
    } catch (err) {
      // Not sent, so it is still owed.
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .update(digest)
          .set({
            lastPeriod: person.lastPeriod,
            lastSentAt: person.lastSentAt,
          })
          .where(mine),
      );
      throw err;
    }
  }

  /** What arrived since the last one, is unread and may still be seen. Anything nobody can check is left out. */
  private async lines(
    db: NodePgDatabase,
    tenant: TenantContext,
    person: typeof digest.$inferSelect,
    at: Date,
  ) {
    const days = person.frequency === 'weekly' ? 7 : 1;
    const since = person.lastSentAt ?? new Date(at.getTime() - days * DAY);
    const rows = await db
      .select()
      .from(inbox)
      .where(
        and(
          eq(inbox.userId, person.userId),
          // Turned off in the app means turned off here too.
          eq(inbox.shown, true),
          isNull(inbox.readAt),
          gte(inbox.createdAt, since),
        ),
      )
      .orderBy(desc(inbox.createdAt));
    const lines: string[] = [];
    for (const row of rows) {
      const check = this.checks.get(row.type.split('.')[0]);
      if (await check?.(db, tenant.tenantId, person.userId, row.link))
        lines.push(row.title);
    }
    return lines;
  }
}
