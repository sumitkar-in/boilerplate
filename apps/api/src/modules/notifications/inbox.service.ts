import {
  NOTIFICATION_DEFAULTS,
  NOTIFICATION_PREFERENCE_CHANNELS,
  NOTIFICATION_TYPES,
  type NotificationPreference,
  type NotificationPreferenceChannel,
  type NotificationType,
} from '@boilerplate/contracts';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { and, count, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { notificationConfig } from '../../core/config/notification.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { inbox, preference } from './entities/inbox';
import { NotificationsService } from './notifications.service';

const listConfig: ListQueryConfig = {
  fields: {
    title: inbox.title,
    body: inbox.body,
    type: inbox.type,
    createdAt: inbox.createdAt,
  },
  searchFields: ['title', 'body'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

export type Recipient = {
  /** Absent for someone with an address and no login: they get the email and have no inbox. */
  userId?: string;
  email: string;
  type: NotificationType;
  title: string;
  body: string;
};

/** A person's inbox and choices, and the one way to tell people something. */
@Injectable()
export class InboxService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly notifications: NotificationsService,
    @Inject(notificationConfig.KEY)
    private readonly config: ConfigType<typeof notificationConfig>,
  ) {}

  /**
   * Tell each recipient once about an event, by the channels they want. `db` is the caller's transaction, so the
   * inbox row is there exactly when the event counts as handled. The caller has already checked who may know.
   */
  async notify(
    db: NodePgDatabase,
    tenant: TenantContext,
    message: { eventId: string; link: string; recipients: Recipient[] },
  ): Promise<void> {
    for (const to of message.recipients) {
      let email = true;
      if (to.userId) {
        const wants = await this.wants(db, to.userId, to.type);
        const added = await db
          .insert(inbox)
          .values({
            userId: to.userId,
            eventId: message.eventId,
            type: to.type,
            title: to.title.slice(0, 300),
            body: to.body,
            link: message.link,
            shown: wants.in_app,
          })
          .onConflictDoNothing()
          .returning({ id: inbox.id });
        if (!added.length) continue;
        email = wants.email;
      }
      if (email)
        await this.notifications.sendEmail(
          tenant,
          to.email,
          to.title,
          to.body,
          [],
          db,
        );
    }
  }

  private async wants(
    db: NodePgDatabase,
    userId: string,
    type: NotificationType,
  ) {
    const rows = await db
      .select()
      .from(preference)
      .where(and(eq(preference.userId, userId), eq(preference.type, type)));
    const chosen = { ...NOTIFICATION_DEFAULTS };
    for (const row of rows)
      chosen[row.channel as NotificationPreferenceChannel] = row.enabled;
    return chosen;
  }

  list(tenant: TenantContext, userId: string, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, inbox, query, listConfig, [
        eq(inbox.userId, userId),
        eq(inbox.shown, true),
      ]),
    );
  }

  async unread(tenant: TenantContext, userId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ unread: count() }).from(inbox).where(this.unreadBy(userId)),
    );
    return { unread: row.unread, pollSeconds: this.config.pollSeconds };
  }

  async markRead(tenant: TenantContext, userId: string, id: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(inbox)
        .set({ readAt: new Date() })
        .where(and(eq(inbox.id, id), eq(inbox.userId, userId)))
        .returning({ id: inbox.id }),
    );
    // Somebody else's reads as not being there.
    if (!rows.length) throw new NotFoundException('Notification not found');
  }

  async markAllRead(tenant: TenantContext, userId: string) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(inbox).set({ readAt: new Date() }).where(this.unreadBy(userId)),
    );
  }

  private unreadBy(userId: string) {
    return and(
      eq(inbox.userId, userId),
      eq(inbox.shown, true),
      isNull(inbox.readAt),
    );
  }

  async preferences(
    tenant: TenantContext,
    userId: string,
  ): Promise<NotificationPreference[]> {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(preference).where(eq(preference.userId, userId)),
    );
    return NOTIFICATION_TYPES.flatMap((type) =>
      NOTIFICATION_PREFERENCE_CHANNELS.map((channel) => ({
        type,
        channel,
        enabled:
          rows.find((r) => r.type === type && r.channel === channel)?.enabled ??
          NOTIFICATION_DEFAULTS[channel],
      })),
    );
  }

  async setPreference(
    tenant: TenantContext,
    userId: string,
    { type, channel, enabled }: NotificationPreference,
  ) {
    const key = and(
      eq(preference.userId, userId),
      eq(preference.type, type),
      eq(preference.channel, channel),
    );
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      if (enabled === NOTIFICATION_DEFAULTS[channel])
        await db.delete(preference).where(key);
      else
        await db
          .insert(preference)
          .values({ userId, type, channel, enabled })
          .onConflictDoUpdate({
            target: [preference.userId, preference.type, preference.channel],
            set: { enabled },
          });
    });
    return this.preferences(tenant, userId);
  }
}
