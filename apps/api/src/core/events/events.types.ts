import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/** Payloads carry ids and small facts only; handlers re-read what they need. Never put PII in a payload. */
export interface DomainEvent<P extends object = Record<string, unknown>> {
  /** `<module>.<entity>.<verb>` */
  type: string;
  /** Payload schema version; bump on a breaking change. */
  version?: number;
  payload: P;
  actorId?: string | null;
}

export interface EventEnvelope<P = Record<string, unknown>> {
  id: string;
  type: string;
  version: number;
  payload: P;
  actorId: string | null;
  createdAt: Date;
}

export interface EventHandlerContext {
  /** Tenant-scoped transaction; the inbox row commits with anything done through it. */
  tx: NodePgDatabase;
  tenant: { id: string; schemaName: string };
}

export interface EventHandlerRegistration {
  /** Event type this handler consumes. */
  eventType: string;
  /** Unique, stable name `<module>.<handler>`; recorded in event_inbox for dedupe. */
  name: string;
  /** Handler is skipped (not retried) for tenants where this feature is off. */
  featureKey: string;
  handle: (event: EventEnvelope, ctx: EventHandlerContext) => Promise<void>;
}
