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

    try {
      await this.handleMessage(data);

      await this.record(data, 'sent');

      this.logger.info(`Notification ${data.logId} sent successfully`);
    } catch (error: unknown) {
      this.logger.error(`Failed to send notification ${data.logId}`, error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      await this.record(data, 'failed', errorMessage);

      throw error;
    }
  }

  /**
   * The sender may queue the job before its transaction commits. Writing the row by its id waits for that commit
   * and then updates it, or records the send if the sender rolled back after all.
   */
  private async record(
    data: NotificationJobPayload,
    status: 'sent' | 'failed',
    error?: string,
  ) {
    await this.tenantDb.withTenantDb(data.tenant, (db) =>
      db
        .insert(notificationLogs)
        .values({
          id: data.logId,
          type: data.type,
          recipient: data.recipient,
          subject: data.subject,
          payload: { subject: data.subject, body: data.body },
          status,
          error,
        })
        .onConflictDoUpdate({
          target: notificationLogs.id,
          set: { status, error: error ?? null, updatedAt: new Date() },
        }),
    );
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
}
