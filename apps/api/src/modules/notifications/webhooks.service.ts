import { randomBytes } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue } from 'bullmq';
import { desc, eq, sql } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { mailConfig } from '../../core/config/mail.config';
import { mfaKeyMaterial } from '../../core/config/mfa-keys';
import { webhookConfig } from '../../core/config/webhook.config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  checkWebhookUrl,
  postWebhook,
  signature,
  WebhookError,
} from './adapters/webhook-sender';
import type { CreateWebhookDto } from './dto/webhook.dto';
import { ntWebhookDelivery, ntWebhookSubscription } from './entities/webhook';
import {
  WEBHOOK_QUEUE,
  type WebhookJob,
  type WebhookTenant,
} from './jobs/webhooks.types';

const RECENT = 20;
const SECRET_BYTES = 32;

@Injectable()
export class WebhooksService {
  private readonly cipher: SecretCipher;

  constructor(
    private readonly tenantDb: TenantDbService,
    @InjectQueue(WEBHOOK_QUEUE) private readonly queue: Queue<WebhookJob>,
    @Inject(webhookConfig.KEY)
    private readonly config: ConfigType<typeof webhookConfig>,
    @Inject(mailConfig.KEY) mail: ConfigType<typeof mailConfig>,
  ) {
    // Shares the server's sealing keys with SMTP; the purpose keeps one from opening the other.
    this.cipher = new SecretCipher('webhook', mail.smtpSecretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      ...mfaKeyMaterial(),
    ]);
  }

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: ntWebhookSubscription.id,
          url: ntWebhookSubscription.url,
          events: ntWebhookSubscription.events,
          enabled: ntWebhookSubscription.enabled,
          failures: ntWebhookSubscription.failures,
        })
        .from(ntWebhookSubscription)
        .orderBy(desc(ntWebhookSubscription.createdAt)),
    );
  }

  /** The signing secret is returned here and never again. */
  async create(tenant: TenantContext, dto: CreateWebhookDto) {
    if (!this.cipher.configured)
      throw new BadRequestException(
        'Webhooks need SMTP_SECRET_KEYS to be set on the server',
      );
    await checkWebhookUrl(dto.url, this.config.allowPrivateHosts).catch(
      (e: unknown) => {
        if (e instanceof WebhookError) throw new BadRequestException(e.message);
        throw e;
      },
    );
    const secret = `whsec_${randomBytes(SECRET_BYTES).toString('base64url')}`;
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(ntWebhookSubscription)
        .values({
          url: dto.url,
          events: dto.events,
          secretEnc: this.cipher.seal(tenant.tenantId, secret),
        })
        .returning({ id: ntWebhookSubscription.id }),
    );
    return { id: row.id, secret };
  }

  /** Switching one back on forgets its earlier failures. */
  async setEnabled(tenant: TenantContext, id: string, enabled: boolean) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(ntWebhookSubscription)
        .set({ enabled, failures: 0 })
        .where(eq(ntWebhookSubscription.id, id))
        .returning({ id: ntWebhookSubscription.id }),
    );
    assertFound(row, 'Webhook');
    return { ok: true as const };
  }

  async remove(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(ntWebhookSubscription)
        .where(eq(ntWebhookSubscription.id, id))
        .returning({ id: ntWebhookSubscription.id }),
    );
    assertFound(row, 'Webhook');
    return { ok: true as const };
  }

  /** The latest deliveries of one subscription. */
  deliveries(tenant: TenantContext, subscriptionId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: ntWebhookDelivery.id,
          eventType: ntWebhookDelivery.eventType,
          status: ntWebhookDelivery.status,
          attempts: ntWebhookDelivery.attempts,
          lastError: ntWebhookDelivery.lastError,
          createdAt: ntWebhookDelivery.createdAt,
        })
        .from(ntWebhookDelivery)
        .where(eq(ntWebhookDelivery.subscriptionId, subscriptionId))
        .orderBy(desc(ntWebhookDelivery.createdAt))
        .limit(RECENT),
    );
  }

  async resend(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(ntWebhookDelivery)
        .set({ status: 'pending', updatedAt: new Date() })
        .where(eq(ntWebhookDelivery.id, id))
        .returning({ id: ntWebhookDelivery.id }),
    );
    assertFound(row, 'Delivery');
    await this.enqueue(tenant, id);
    return { ok: true as const };
  }

  /** Queues one delivery; the queue retries it with a doubling wait. */
  async enqueue(tenant: WebhookTenant, deliveryId: string) {
    await this.queue.add(
      'deliver',
      {
        tenant: {
          tenantId: tenant.tenantId,
          schemaName: tenant.schemaName,
        },
        deliveryId,
      },
      {
        attempts: this.config.maxAttempts,
        backoff: { type: 'exponential', delay: this.config.retryDelayMs },
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  /** One attempt. Throws when it should be tried again. */
  async deliver(tenant: WebhookTenant, deliveryId: string, last: boolean) {
    const context = tenant as TenantContext;
    const [found] = await this.tenantDb.withTenantDb(context, (db) =>
      db
        .select({
          delivery: ntWebhookDelivery,
          subscription: ntWebhookSubscription,
        })
        .from(ntWebhookDelivery)
        .innerJoin(
          ntWebhookSubscription,
          eq(ntWebhookSubscription.id, ntWebhookDelivery.subscriptionId),
        )
        .where(eq(ntWebhookDelivery.id, deliveryId)),
    );
    // Not there yet (the event is still committing) is worth another try; so is nothing else.
    if (!found) throw new Error('Delivery not found');
    const { delivery, subscription } = found;
    if (delivery.status === 'delivered' || !subscription.enabled) return;

    const body = JSON.stringify({
      id: delivery.eventId,
      type: delivery.eventType,
      data: delivery.payload,
    });
    let error: string | null = null;
    try {
      const secret = this.cipher.open(tenant.tenantId, subscription.secretEnc);
      await postWebhook(
        subscription.url,
        {
          'x-webhook-id': delivery.eventId,
          'x-webhook-signature': signature(
            secret,
            Math.floor(Date.now() / 1000),
            body,
          ),
        },
        body,
        {
          allowPrivate: this.config.allowPrivateHosts,
          timeoutMs: this.config.timeoutMs,
        },
      );
    } catch (e) {
      error =
        e instanceof WebhookError
          ? e.message
          : 'The delivery could not be made';
    }

    await this.tenantDb.withTenantDb(context, async (db) => {
      await db
        .update(ntWebhookDelivery)
        .set({
          status: !error ? 'delivered' : last ? 'failed' : 'pending',
          attempts: sql`${ntWebhookDelivery.attempts} + 1`,
          lastError: error,
          updatedAt: new Date(),
        })
        .where(eq(ntWebhookDelivery.id, delivery.id));
      if (error && !last) return;
      const [counted] = await db
        .update(ntWebhookSubscription)
        .set({
          failures: error ? sql`${ntWebhookSubscription.failures} + 1` : 0,
        })
        .where(eq(ntWebhookSubscription.id, subscription.id))
        .returning({ failures: ntWebhookSubscription.failures });
      if (counted.failures >= this.config.disableAfter)
        await db
          .update(ntWebhookSubscription)
          .set({ enabled: false })
          .where(eq(ntWebhookSubscription.id, subscription.id));
    });
    if (error) throw new WebhookError(error);
  }
}
