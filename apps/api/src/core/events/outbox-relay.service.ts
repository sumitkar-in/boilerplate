import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { TenantDbService } from '../database/tenant-db.service';
import { eventInbox, eventOutbox } from '../database/schema/tenant-schema';
import { backoffMs, truncateError } from './backoff';
import { EventRegistry } from './event-registry.service';
import type { EventEnvelope } from './events.types';

export interface RelayTenant {
  id: string;
  schemaName: string;
}

const BATCH_SIZE = 50;

/**
 * Drains one tenant's outbox. Claiming is a short transaction (lease + attempts) and handlers run
 * AFTER it commits, each in its own transaction together with its inbox row, so no row locks are
 * held while handlers run. An expired lease is the crash recovery.
 */
@Injectable()
export class OutboxRelayService {
  private readonly logger = new Logger(OutboxRelayService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly registry: EventRegistry,
    private readonly featureFlags: FeatureFlagsService,
    private readonly config: ConfigService,
  ) {}

  private get tuning() {
    const get = (k: string) => this.config.getOrThrow<number>(k);
    return {
      leaseMs: get('EVENTS_LEASE_MS'),
      maxAttempts: get('EVENTS_MAX_ATTEMPTS'),
      backoff: {
        baseMs: get('EVENTS_BACKOFF_BASE_MS'),
        capMs: get('EVENTS_BACKOFF_CAP_MS'),
      },
    };
  }

  /**
   * Time comes from the database clock (`now()`), so app/DB clock skew cannot hide due rows.
   * Tests may pass `at` to move time deterministically.
   */
  async drainTenant(tenant: RelayTenant, at?: Date): Promise<number> {
    const now: SQL = at ? sql`${at.toISOString()}::timestamptz` : sql`now()`;
    const claimed = await this.claim(tenant, now);
    for (const row of claimed) await this.dispatch(tenant, row, now);
    return claimed.length;
  }

  private claim(tenant: RelayTenant, now: SQL) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const due = await tx
          .select({ id: eventOutbox.id })
          .from(eventOutbox)
          .where(
            and(
              eq(eventOutbox.status, 'pending'),
              lte(eventOutbox.nextAttemptAt, now),
              or(
                isNull(eventOutbox.lockedUntil),
                lte(eventOutbox.lockedUntil, now),
              ),
            ),
          )
          .orderBy(asc(eventOutbox.createdAt))
          .limit(BATCH_SIZE)
          .for('update', { skipLocked: true });
        if (due.length === 0) return [];
        return tx
          .update(eventOutbox)
          .set({
            lockedUntil: sql`${now} + ${this.tuning.leaseMs} * interval '1 millisecond'`,
            attempts: sql`${eventOutbox.attempts} + 1`,
          })
          .where(
            inArray(
              eventOutbox.id,
              due.map((d) => d.id),
            ),
          )
          .returning();
      }),
    );
  }

  private async dispatch(
    tenant: RelayTenant,
    row: typeof eventOutbox.$inferSelect,
    now: SQL,
  ): Promise<void> {
    const event: EventEnvelope = {
      id: row.id,
      type: row.eventType,
      version: row.eventVersion,
      payload: row.payload as Record<string, unknown>,
      actorId: row.actorId,
      createdAt: row.createdAt,
    };
    let failure: unknown;
    for (const handler of this.registry.handlersFor(row.eventType)) {
      if (!(await this.featureFlags.isEnabled(tenant.id, handler.featureKey)))
        continue;
      try {
        await this.tenantDb.withTenantDb(tenant, (db) =>
          db.transaction(async (tx) => {
            const inserted = await tx
              .insert(eventInbox)
              .values({ eventId: row.id, handler: handler.name })
              .onConflictDoNothing()
              .returning({ eventId: eventInbox.eventId });
            if (inserted.length === 0) return; // already handled
            await handler.handle(event, { tx, tenant });
          }),
        );
      } catch (e) {
        failure ??= e;
        this.logger.warn(
          `handler ${handler.name} failed for event ${row.id}: ${truncateError(e, 200)}`,
        );
      }
    }
    await this.settle(tenant, row, failure, now);
  }

  private settle(
    tenant: RelayTenant,
    row: typeof eventOutbox.$inferSelect,
    failure: unknown,
    now: SQL,
  ) {
    const patch =
      failure === undefined
        ? {
            status: 'dispatched',
            dispatchedAt: now,
            lockedUntil: null,
            lastError: null,
          }
        : row.attempts >= this.tuning.maxAttempts
          ? {
              status: 'dead',
              lockedUntil: null,
              lastError: truncateError(failure),
            }
          : {
              nextAttemptAt: sql`${now} + ${backoffMs(row.attempts, this.tuning.backoff)} * interval '1 millisecond'`,
              lockedUntil: null,
              lastError: truncateError(failure),
            };
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(eventOutbox).set(patch).where(eq(eventOutbox.id, row.id)),
    );
  }
}
