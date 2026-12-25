import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { notificationConfig } from '../../core/config/notification.config';
import { InboxController } from './inbox.controller';
import { InboxService } from './inbox.service';
import { DigestService } from './digest.service';
import { webhookConfig } from '../../core/config/webhook.config';
import { WEBHOOK_QUEUE } from './jobs/webhooks.types';
import { WebhookEventsHandler } from './webhook-events.handler';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { ApprovalReminderHandler } from './approval-reminder.handler';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannelAdapter,
} from './adapters/channel';
import { ChannelRegistry } from './adapters/channel.registry';
import { EmailAdapterFactory } from './adapters/email-adapter.factory';
import { EmailChannel } from './adapters/email.channel';
import { SmtpConfigService } from './smtp-config.service';
import { SmtpController } from './smtp.controller';
import { NOTIFICATIONS_QUEUE } from './jobs/notifications.types';

/** One entry per channel that can send. */
const CHANNEL_ADAPTERS = [EmailChannel];

@Module({
  imports: [
    BullModule.registerQueue({ name: 'digest' }),
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    BullModule.registerQueue({ name: WEBHOOK_QUEUE }),
    ConfigModule.forFeature(webhookConfig),
    ConfigModule.forFeature(notificationConfig),
    TenantsModule,
  ],
  controllers: [
    NotificationsController,
    InboxController,
    SmtpController,
    WebhooksController,
  ],
  providers: [
    NotificationsService,
    InboxService,
    DigestService,
    SmtpConfigService,
    EmailAdapterFactory,
    ...CHANNEL_ADAPTERS,
    {
      provide: NOTIFICATION_CHANNELS,
      useFactory: (...adapters: NotificationChannelAdapter[]) => adapters,
      inject: CHANNEL_ADAPTERS,
    },
    ChannelRegistry,
    ApprovalReminderHandler,
    WebhooksService,
    WebhookEventsHandler,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Other modules access this module's data through NotificationsService —
  // never by importing entities/ directly. See: skills/nestjs-module/SKILL.md
  exports: [
    NotificationsService,
    InboxService,
    DigestService,
    EmailAdapterFactory,
    ChannelRegistry,
    WebhooksService,
  ],
})
export class NotificationsModule {}
