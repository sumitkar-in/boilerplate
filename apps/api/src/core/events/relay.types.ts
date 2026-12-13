export const EVENTS_RELAY_QUEUE = 'events-relay';
export const EVENTS_RELAY_SWEEP_JOB = 'sweep';
export const EVENTS_RELAY_DRAIN_JOB = 'drain';
export const EVENTS_RELAY_SWEEP_EVERY_MS = 30_000;

export interface EventsRelayDrainJobData {
  tenantId: string;
  schemaName: string;
}

/** One job per tenant at a time: overlapping sweeps cannot double-run a tenant. */
export const relayJobId = (tenantId: string): string =>
  `events-relay-${tenantId}`;
