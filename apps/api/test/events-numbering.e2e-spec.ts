import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { EventRegistry } from '../src/core/events/event-registry.service';
import { EventsService } from '../src/core/events/events.service';
import { ConfigService } from '@nestjs/config';
import { OutboxRelayService } from '../src/core/events/outbox-relay.service';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import type { FeatureFlagsService } from '../src/core/feature-flags/feature-flags.service';
import { NumberingService } from '../src/core/numbering/numbering.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

/** Real-Postgres checks of the concurrency guarantees in core/events and core/numbering. */
const MAX_EVENT_ATTEMPTS = 8;
const relayConfig = new ConfigService({
  EVENTS_MAX_ATTEMPTS: MAX_EVENT_ATTEMPTS,
  EVENTS_LEASE_MS: 120_000,
  EVENTS_BACKOFF_BASE_MS: 5_000,
  EVENTS_BACKOFF_CAP_MS: 1_800_000,
});

describe('core/events + core/numbering (Postgres)', () => {
  let tenant: TestTenant;
  let pool: Pool;
  let tenantDb: TenantDbService;
  const events = new EventsService();
  const numbering = new NumberingService();
  const enabled = new Set(['crm', 'accounting']);
  const flags = {
    isEnabled: (_t: string, key: string) => Promise.resolve(enabled.has(key)),
  };
  let registry: EventRegistry;
  let relay: OutboxRelayService;
  let ctx: { id: string; schemaName: string };

  beforeAll(async () => {
    tenant = await provisionTestTenant();
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
    tenantDb = new TenantDbService(pool);
    ctx = { id: tenant.tenantId, schemaName: tenant.schemaName };
  });
  afterAll(async () => {
    await pool.end();
    await teardownTestTenant(tenant);
  });
  beforeEach(async () => {
    registry = new EventRegistry();
    relay = new OutboxRelayService(
      tenantDb,
      registry,
      flags as unknown as FeatureFlagsService,
      relayConfig,
    );
    await tenantDb.withTenantDb(ctx, (db) =>
      db.execute(sql`DELETE FROM event_outbox`),
    );
  });

  const publish = (n: number) =>
    tenantDb.withTenantDb(ctx, (db) =>
      db.transaction(async (tx) => {
        for (let i = 0; i < n; i++) {
          await events.publish(tx, {
            type: 'crm.lead.converted',
            payload: { i },
          });
        }
      }),
    );
  const outbox = () =>
    tenantDb.withTenantDb(
      ctx,
      async (db) => (await db.execute(sql`SELECT * FROM event_outbox`)).rows,
    );

  it('events commit and roll back with the caller transaction', async () => {
    await expect(
      tenantDb.withTenantDb(ctx, (db) =>
        db.transaction(async (tx) => {
          await events.publish(tx, { type: 'crm.lead.converted', payload: {} });
          throw new Error('rollback');
        }),
      ),
    ).rejects.toThrow('rollback');
    expect(await outbox()).toHaveLength(0);
    await publish(1);
    expect(await outbox()).toHaveLength(1);
  });

  it('two relays handle each event exactly once', async () => {
    const seen: string[] = [];
    registry.register({
      eventType: 'crm.lead.converted',
      name: 'accounting.test-handler',
      featureKey: 'accounting',
      handle: async (e) => {
        await new Promise((r) => setTimeout(r, 20));
        seen.push(e.id);
      },
    });
    await publish(12);
    const second = new OutboxRelayService(
      tenantDb,
      registry,
      flags as unknown as FeatureFlagsService,
      relayConfig,
    );
    await Promise.all([
      relay.drainTenant(ctx),
      second.drainTenant(ctx),
      relay.drainTenant(ctx),
    ]);
    expect(seen).toHaveLength(12);
    expect(new Set(seen).size).toBe(12);
    const rows = await outbox();
    expect(rows.every((r) => r.status === 'dispatched')).toBe(true);
  });

  it('retries with backoff, then dispatches; a handled handler is not re-run', async () => {
    let calls = 0;
    let okCalls = 0;
    registry.register({
      eventType: 'crm.lead.converted',
      name: 'crm.always-ok',
      featureKey: 'crm',
      handle: () => ((okCalls += 1), Promise.resolve()),
    });
    registry.register({
      eventType: 'crm.lead.converted',
      name: 'accounting.flaky',
      featureKey: 'accounting',
      handle: () =>
        ++calls < 2 ? Promise.reject(new Error('boom')) : Promise.resolve(),
    });
    await publish(1);
    const t0 = new Date(Date.now() + 10_000); // ahead of any app/DB clock skew
    await relay.drainTenant(ctx, t0);
    let [row] = await outbox();
    expect(row.status).toBe('pending');
    expect(row.attempts).toBe(1);
    expect(String(row.last_error)).toContain('boom');
    expect(new Date(row.next_attempt_at as string).getTime()).toBeGreaterThan(
      t0.getTime(),
    );
    expect(await relay.drainTenant(ctx, t0)).toBe(0); // not due yet
    await relay.drainTenant(ctx, new Date(t0.getTime() + 60_000));
    [row] = await outbox();
    expect(row.status).toBe('dispatched');
    expect(calls).toBe(2);
    expect(okCalls).toBe(1);
  });

  it('marks an event dead after the maximum attempts', async () => {
    registry.register({
      eventType: 'crm.lead.converted',
      name: 'accounting.always-fails',
      featureKey: 'accounting',
      handle: () => Promise.reject(new Error('nope')),
    });
    await publish(1);
    let now = new Date(Date.now() + 10_000);
    for (let i = 0; i < MAX_EVENT_ATTEMPTS; i++) {
      await relay.drainTenant(ctx, now);
      now = new Date(now.getTime() + 60 * 60_000);
    }
    const [row] = await outbox();
    expect(row.status).toBe('dead');
    expect(row.attempts).toBe(MAX_EVENT_ATTEMPTS);
  });

  it('skips handlers whose feature is off', async () => {
    const handle = jest.fn().mockResolvedValue(undefined);
    registry.register({
      eventType: 'crm.lead.converted',
      name: 'people.skipped',
      featureKey: 'people',
      handle,
    });
    await publish(1);
    await relay.drainTenant(ctx);
    expect(handle).not.toHaveBeenCalled();
    expect((await outbox())[0].status).toBe('dispatched');
  });

  describe('numbering', () => {
    const issue = (series: string, period = '', opts = {}) =>
      tenantDb.withTenantDb(ctx, (db) =>
        db.transaction((tx) => numbering.next(tx, series, period, opts)),
      );

    it('20 concurrent issuers get 1..20 with no duplicate and no gap', async () => {
      const got = await Promise.all(
        Array.from({ length: 20 }, () => issue('test.concurrent', '2026-27')),
      );
      expect(got.map((g) => Number(g.value)).sort((a, b) => a - b)).toEqual(
        Array.from({ length: 20 }, (_, i) => i + 1),
      );
    });

    it('a rolled-back transaction hands its number back', async () => {
      const first = await issue('test.rollback', '', {
        prefix: 'R-',
        padding: 3,
      });
      expect(first.formatted).toBe('R-001');
      await expect(
        tenantDb.withTenantDb(ctx, (db) =>
          db.transaction(async (tx) => {
            await numbering.next(tx, 'test.rollback');
            throw new Error('abort');
          }),
        ),
      ).rejects.toThrow('abort');
      expect((await issue('test.rollback')).formatted).toBe('R-002');
    });

    it('periods are independent series', async () => {
      expect((await issue('test.period', '2025-26')).value).toBe(1n);
      expect((await issue('test.period', '2026-27')).value).toBe(1n);
      expect((await issue('test.period', '2025-26')).value).toBe(2n);
    });
  });
});
