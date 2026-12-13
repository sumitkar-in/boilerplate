import { Injectable } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eventOutbox } from '../database/schema/tenant-schema';
import { assertEventName } from './event-name';
import type { DomainEvent } from './events.types';

@Injectable()
export class EventsService {
  /**
   * Writes the event into the outbox using the CALLER's transaction handle (`db.transaction(tx => ...)`),
   * so the event commits or rolls back together with the data change. Do not pass a plain
   * `withTenantDb` handle outside a transaction if atomicity matters.
   */
  async publish(tx: NodePgDatabase, event: DomainEvent): Promise<string> {
    assertEventName(event.type);
    const [row] = await tx
      .insert(eventOutbox)
      .values({
        eventType: event.type,
        eventVersion: event.version ?? 1,
        payload: event.payload,
        actorId: event.actorId ?? null,
      })
      .returning({ id: eventOutbox.id });
    return row.id;
  }
}
