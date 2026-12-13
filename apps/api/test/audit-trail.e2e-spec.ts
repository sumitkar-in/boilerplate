import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { AuditExportProcessor } from '../src/core/audit/audit-export.processor';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { Pool } from 'pg';

describe('Audit trail (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let member: string;
  let pool: Pool;
  const api = () => request(app.getHttpServer());
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const get = (url: string, t = owner) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${t}`);
  const post = (url: string, body: object = {}, t = owner) =>
    api().post(`/api/v1${url}`).set('Authorization', `Bearer ${t}`).send(body);
  // The interceptor writes in the background; wait until the trail shows what was just done.
  const trail = async (qs = '') => {
    for (let i = 0; i < 20; i++) {
      const body = (await get(`/audit-trail${qs}`).expect(200)).body;
      if (body.total > 0) return body;
      await new Promise((r) => setTimeout(r, 100));
    }
    return (await get(`/audit-trail${qs}`).expect(200)).body;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: [] });
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eUserPassw0rd!',
    }).expect(201);
    member = await login(email, 'E2eUserPassw0rd!');
    await api()
      .post('/api/v1/org/branches')
      .set('Authorization', `Bearer ${owner}`)
      .send({ code: 'B2', name: 'Second' })
      .expect(201);
  });
  afterAll(async () => {
    await pool.end();
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('records who did what to which record, and the outcome', async () => {
    const t = await trail('?entity=org/branches');
    const row = t.rows.find((r: { action: string }) =>
      r.action.startsWith('POST'),
    );
    expect(row).toMatchObject({ entity: 'org/branches', outcome: 'success' });
    expect(row.userEmail).toBe(tenant.ownerEmail);
    expect(row.hash).toMatch(/^[0-9a-f]{64}$/);
    // A refused write is in the trail too.
    await post('/org/branches', { code: 'B2', name: 'Again' }).expect(409);
    await new Promise((r) => setTimeout(r, 300));
    const failed = (await get('/audit-trail?outcome=error').expect(200)).body;
    expect(failed.total).toBeGreaterThan(0);
  });

  it('filters by day, person and text, with a total', async () => {
    const all = (await get('/audit-trail').expect(200)).body;
    expect(all.total).toBeGreaterThan(1);
    const today = new Date().toISOString().slice(0, 10);
    expect(
      (await get(`/audit-trail?from=${today}&to=${today}`).expect(200)).body
        .total,
    ).toBe(all.total);
    expect(
      (await get('/audit-trail?to=2000-01-01').expect(200)).body.total,
    ).toBe(0);
    expect(
      (await get('/audit-trail?search=branches&limit=1').expect(200)).body.rows,
    ).toHaveLength(1);
    await get('/audit-trail?outcome=maybe').expect(400);
  });

  it('is for admins only', async () => {
    await get('/audit-trail', member).expect(403);
    await get('/audit-trail/verify', member).expect(403);
  });

  it('verifies the chain, finds an edit, and refuses edits and deletes', async () => {
    const ok = (await get('/audit-trail/verify').expect(200)).body;
    expect(ok).toMatchObject({ valid: true, brokenAtSeq: null });
    expect(ok.checked).toBeGreaterThan(1);
    // The database refuses an edit or a delete outright.
    await expect(
      pool.query('UPDATE audit_logs SET action = $1 WHERE tenant_id = $2', [
        'x',
        tenant.tenantId,
      ]),
    ).rejects.toThrow(/append-only/);
    await expect(
      pool.query('DELETE FROM audit_logs WHERE tenant_id = $1', [
        tenant.tenantId,
      ]),
    ).rejects.toThrow(/append-only/);
    // Someone with the purge switch (a database owner) can still tamper: the chain shows where.
    const c = await pool.connect();
    try {
      await c.query("SELECT set_config('app.audit_purge', 'on', false)");
      const target = (
        await c.query(
          'SELECT seq FROM audit_logs WHERE tenant_id = $1 ORDER BY seq OFFSET 1 LIMIT 1',
          [tenant.tenantId],
        )
      ).rows[0].seq as string;
      await c.query("UPDATE audit_logs SET action = 'forged' WHERE seq = $1", [
        target,
      ]);
      const broken = (await get('/audit-trail/verify').expect(200)).body;
      expect(broken).toMatchObject({
        valid: false,
        brokenAtSeq: Number(target),
      });
      await c.query(
        "UPDATE audit_logs SET action = 'POST org/branches' WHERE seq = $1",
        [target],
      );
    } finally {
      await c.query("SELECT set_config('app.audit_purge', 'off', false)");
      c.release();
    }
  });

  it('exports the filtered trail as CSV in the worker', async () => {
    const uploaded: Array<{ path: string; content: Buffer }> = [];
    const processor = new AuditExportProcessor(app.get(AuditLogService), {
      uploadFile: (a: { path: string; content: Buffer }) => {
        uploaded.push(a);
        return Promise.resolve({ key: a.path });
      },
    } as never);
    const result = await processor.process({
      id: '1',
      data: {
        tenantId: tenant.tenantId,
        userId: 'u',
        filter: { entity: 'org/branches' },
      },
      updateProgress: jest.fn(),
    } as never);
    expect(result.rowCount).toBeGreaterThan(0);
    expect(result.truncated).toBe(false);
    const csv = uploaded[0].content.toString();
    expect(csv.split('\r\n')[0]).toBe(
      'seq,time,user,action,entity,entityId,outcome,ip,hash',
    );
    expect(csv).toContain('org/branches');
    await post('/audit-trail/export', { entity: 'org/branches' }).expect(202);
  });
});
