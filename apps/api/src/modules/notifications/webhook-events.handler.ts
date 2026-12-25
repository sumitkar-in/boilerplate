import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { WEBHOOK_EVENTS } from '@boilerplate/contracts';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import { ntWebhookDelivery, ntWebhookSubscription } from './entities/webhook';
import { WebhooksService } from './webhooks.service';

/** Turns a domain event into one delivery per subscriber. Nothing is sent from here: the worker does that. */
@Injectable()
export class WebhookEventsHandler implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly webhooks: WebhooksService,
  ) {}

  onModuleInit() {
    for (const eventType of WEBHOOK_EVENTS)
      this.events.register({
        eventType,
        name: `notifications.webhook.${eventType}`,
        featureKey: 'notifications',
        handle: (event, ctx) => this.record(event, ctx),
      });
  }

  private async record(
    event: EventEnvelope,
    { tx, tenant }: EventHandlerContext,
  ) {
    const subscribers = await tx
      .select({ id: ntWebhookSubscription.id })
      .from(ntWebhookSubscription)
      .where(
        and(
          eq(ntWebhookSubscription.enabled, true),
          sql`${ntWebhookSubscription.events} ? ${event.type}`,
        ),
      );
    for (const { id } of subscribers) {
      const [row] = await tx
        .insert(ntWebhookDelivery)
        .values({
          subscriptionId: id,
          eventId: event.id,
          eventType: event.type,
          payload: event.payload,
        })
        .onConflictDoNothing()
        .returning({ id: ntWebhookDelivery.id });
      // The job may start before this commits; it then finds nothing and tries again.
      if (row)
        await this.webhooks.enqueue(
          { tenantId: tenant.id, schemaName: tenant.schemaName },
          row.id,
        );
    }
  }
}
