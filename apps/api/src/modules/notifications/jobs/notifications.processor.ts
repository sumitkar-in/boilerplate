import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { ChannelRegistry } from '../adapters/channel.registry';
import {
  NOTIFICATIONS_QUEUE,
  NotificationJobPayload,
} from './notifications.types';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { notificationLogs } from '../entities/notification-logs';
import { eq } from 'drizzle-orm';

@Processor(NOTIFICATIONS_QUEUE, { concurrency: 5 })
export class NotificationsProcessor extends WorkerHost {
  constructor(
    private readonly logger: PinoLogger,
    private readonly tenantDb: TenantDbService,
    private readonly channels: ChannelRegistry,
  ) {
    super();
    this.logger.setContext(NotificationsProcessor.name);
  }

  async process(job: Job<NotificationJobPayload>) {
    this.logger.info(`Processing notification job ${job.id}`);
    const data = job.data;

    const tenant = data.tenant;

    try {
      if (data.type === 'webhook') {
        await this.handleWebhook(data);
      } else {
        await this.handleMessage(data);
      }

      await this.tenantDb.withTenantDb(tenant, async (db) => {
        await db
          .update(notificationLogs)
          .set({ status: 'sent', updatedAt: new Date() })
          .where(eq(notificationLogs.id, data.logId));
      });

      this.logger.info(`Notification ${data.logId} sent successfully`);
    } catch (error: unknown) {
      this.logger.error(`Failed to send notification ${data.logId}`, error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      await this.tenantDb.withTenantDb(tenant, async (db) => {
        await db
          .update(notificationLogs)
          .set({
            status: 'failed',
            error: errorMessage,
            updatedAt: new Date(),
          })
          .where(eq(notificationLogs.id, data.logId));
      });

      throw error;
    }
  }

  private async handleMessage(
    data: import('./notifications.types').SendMessageJobData,
  ) {
    const result = await this.channels.get(data.type).send(data.tenant, {
      to: data.recipient,
      subject: data.subject,
      body: data.body,
      attachments: data.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.contentBase64, 'base64'),
      })),
    });
    this.logger.info(
      `${data.type} ${data.logId} sent via ${result.via} (message ${result.messageId ?? 'unknown'})`,
    );
  }

  private async handleWebhook(
    data: import('./notifications.types').SendWebhookJobData,
  ) {
    const response = await fetch(data.recipient, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data.payload),
    });

    if (!response.ok) {
      throw new Error(`Webhook responded with status ${response.status}`);
    }
    this.logger.info(`Webhook sent to ${data.recipient}`);
  }
}
