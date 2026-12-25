import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { ApprovalReminderHandler } from './approval-reminder.handler';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { EmailAdapterFactory } from './adapters/email-adapter.factory';
import { SmtpConfigService } from './smtp-config.service';
import { SmtpController } from './smtp.controller';
import { NOTIFICATIONS_QUEUE } from './jobs/notifications.types';

@Module({
  imports: [
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    TenantsModule,
  ],
  controllers: [NotificationsController, SmtpController],
  providers: [
    NotificationsService,
    SmtpConfigService,
    EmailAdapterFactory,
    ApprovalReminderHandler,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Other modules access this module's data through NotificationsService —
  // never by importing entities/ directly. See: skills/nestjs-module/SKILL.md
  exports: [NotificationsService, EmailAdapterFactory],
})
export class NotificationsModule {}
