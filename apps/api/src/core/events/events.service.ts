import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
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
  /** Events of these types that have failed, newest first: still retrying or given up (`dead`). */
  async failed(db: NodePgDatabase, types: string[], limit: number) {
    if (!types.length) return [];
    return db
      .select({
        id: eventOutbox.id,
        eventType: eventOutbox.eventType,
        status: eventOutbox.status,
        attempts: eventOutbox.attempts,
        lastError: eventOutbox.lastError,
        createdAt: eventOutbox.createdAt,
      })
      .from(eventOutbox)
      .where(
        and(
          inArray(eventOutbox.eventType, types),
          isNotNull(eventOutbox.lastError),
          ne(eventOutbox.status, 'dispatched'),
        ),
      )
      .orderBy(desc(eventOutbox.createdAt))
      .limit(limit);
  }

  /**
   * Puts a given-up event back in the queue under the same id, so handlers that already ran are skipped.
   * False when there is no such dead event.
   */
  async requeue(db: NodePgDatabase, id: string, types: string[]) {
    if (!types.length) return false;
    const rows = await db
      .update(eventOutbox)
      .set({
        status: 'pending',
        attempts: 0,
        nextAttemptAt: sql`now()`,
        lockedUntil: null,
      })
      .where(
        and(
          eq(eventOutbox.id, id),
          eq(eventOutbox.status, 'dead'),
          inArray(eventOutbox.eventType, types),
        ),
      )
      .returning({ id: eventOutbox.id });
    return rows.length > 0;
  }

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
