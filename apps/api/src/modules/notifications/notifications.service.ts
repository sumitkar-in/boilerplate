import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  NOTIFICATIONS_QUEUE,
  NotificationJobPayload,
} from './jobs/notifications.types';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { notificationLogs, SUBJECT_LENGTH } from './entities/notification-logs';
import type { ChannelMessage, NotificationChannel } from './adapters/channel';
import { ChannelRegistry } from './adapters/channel.registry';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import { listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';

const listConfig: ListQueryConfig = {
  fields: {
    recipient: notificationLogs.recipient,
    subject: notificationLogs.subject,
    status: notificationLogs.status,
    createdAt: notificationLogs.createdAt,
  },
  searchFields: ['recipient', 'subject'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

@Injectable()
export class NotificationsService {
  constructor(
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly queue: Queue<NotificationJobPayload>,
    private readonly tenantDb: TenantDbService,
    private readonly channels: ChannelRegistry,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, notificationLogs, query, listConfig),
    );
  }

  /** The send log exists only where the module is on: a user's own "send" is refused plainly otherwise. */
  assertEnabled(tenant: TenantContext) {
    if (!tenant.enabledFeatures.has('notifications'))
      throw new ConflictException('Turn on Notifications to send email');
  }

  sendEmail(
    tenant: TenantContext,
    recipient: string,
    subject: string,
    body: string,
    attachments: ChannelMessage['attachments'] = [],
    db?: NodePgDatabase,
  ) {
    return this.send(
      tenant,
      'email',
      { to: recipient, subject, body, attachments },
      db,
    );
  }

  /**
   * Queues a message on any channel; refused before anything is logged when the channel has no adapter. A caller
   * inside a transaction passes it, so that no second connection is taken while the first is held.
   */
  async send(
    tenant: TenantContext,
    channel: NotificationChannel,
    message: ChannelMessage,
    db?: NodePgDatabase,
  ) {
    this.channels.get(channel);
    const { to: recipient, body, attachments = [] } = message;
    // Cut to what the log holds: a long title must not lose the message.
    const subject = message.subject?.slice(0, SUBJECT_LENGTH);
    const write = async (on: NodePgDatabase) => {
      const [inserted] = await on
        .insert(notificationLogs)
        .values({
          type: channel,
          recipient,
          subject,
          payload: { subject, body },
        })
        .returning({ id: notificationLogs.id });
      return inserted.id;
    };
    const logId = db
      ? await write(db)
      : await this.tenantDb.withTenantDb(tenant, write);

    await this.queue.add(
      channel,
      {
        type: channel,
        tenant,
        logId,
        recipient,
        subject,
        body,
        ...(attachments.length > 0 && {
          attachments: attachments.map((f) => ({
            filename: f.filename,
            contentBase64: f.content.toString('base64'),
          })),
        }),
      },
      // A job that carries a document is not kept once it has run.
      attachments.length > 0
        ? { removeOnComplete: true, removeOnFail: true }
        : {},
    );

    return logId;
  }
}
