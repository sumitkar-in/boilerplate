import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting integration status and audit view (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('lists what is not set up and retries only a given-up event', async () => {
    const before = (await get('/accounting/integration').expect(200)).body;
    expect(before.baseCurrency).toBeNull();
    expect(before.unposted).toEqual([]);
    expect(before.sources).toEqual([]);
    expect(before.missingSystemLedgers).toContain('round_off');
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    const after = (await get('/accounting/integration').expect(200)).body;
    expect(after.missingSystemLedgers).toEqual([]);
    expect(after.missingVoucherKinds).toEqual([]);

    const inTenant = (query: ReturnType<typeof sql>) =>
      app
        .get(TenantDbService)
        .withTenantDb(
          { id: tenant.tenantId, schemaName: tenant.schemaName },
          (db) => db.execute(query),
        );
    const { rows } = await inTenant(
      sql`INSERT INTO event_outbox (event_type, event_version, payload, status, attempts, last_error)
          VALUES ('crm.lead.converted', 1, '{}'::jsonb, 'dead', 8, 'boom') RETURNING id`,
    );
    const id = (rows[0] as { id: string }).id;
    const failed = (await get('/accounting/integration').expect(200)).body
      .failedEvents;
    expect(failed.map((e: { id: string }) => e.id)).toContain(id);
    await post(`/accounting/integration/events/${id}/retry`).expect(200);
    await post(`/accounting/integration/events/${id}/retry`).expect(409);
  });

  it("shows only accounting's rows of the audit trail", async () => {
    const trail = (await get('/accounting/audit?limit=200').expect(200)).body;
    expect(trail.total).toBeGreaterThan(0);
    const rows = trail.rows as Array<{
      action: string;
      entity: string | null;
      metadata: Record<string, unknown>;
    }>;
    // The generic write rows are there too, not only accounting's own named actions.
    expect(rows.map((r) => r.entity)).toContain('accounting/chart');
    for (const row of rows) {
      expect(
        row.action.startsWith('accounting.') ||
          !!row.entity?.startsWith('accounting'),
      ).toBe(true);
      expect(row.metadata.ip).toBeUndefined();
    }
  });
});
