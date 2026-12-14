import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { Pool } from 'pg';

describe('Per-tenant SMTP settings (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let pool: Pool;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = () => auth(api().get('/api/v1/notifications/smtp'));
  const put = (body: object) =>
    auth(api().put('/api/v1/notifications/smtp')).send(body);
  const valid = {
    host: '8.8.8.8',
    port: 587,
    secure: false,
    username: 'mailer',
    password: 'hunter2-secret',
    fromEmail: 'billing@acme.test',
    fromName: 'Acme',
    enabled: true,
  };

  beforeAll(async () => {
    app = await createTestApp();
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    tenant = await provisionTestTenant({ features: ['notifications'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
  });

  afterAll(async () => {
    await pool.end();
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('starts with no settings', async () => {
    const res = await get().expect(200);
    expect(res.body === null || Object.keys(res.body).length === 0).toBe(true);
  });

  it('refuses private hosts, odd ports and bad input', async () => {
    await put({ ...valid, host: '169.254.169.254' }).expect(400);
    await put({ ...valid, host: '127.0.0.1' }).expect(400);
    await put({ ...valid, host: '10.0.0.8' }).expect(400);
    await put({ ...valid, port: 22 }).expect(400);
    await put({ ...valid, fromEmail: 'nope' }).expect(400);
    await put({ ...valid, host: 'localhost' }).expect(400);
  });

  it('saves the password sealed and never returns it', async () => {
    const saved = (await put(valid).expect(200)).body;
    expect(saved).toMatchObject({
      host: '8.8.8.8',
      port: 587,
      username: 'mailer',
      hasPassword: true,
      enabled: true,
    });
    expect(JSON.stringify(saved)).not.toContain('hunter2');
    expect(JSON.stringify((await get().expect(200)).body)).not.toContain(
      'hunter2',
    );
    const { rows } = await pool.query(
      `SELECT password_enc FROM "${tenant.schemaName}".nt_smtp_configs`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].password_enc).toMatch(/^v1\./);
    expect(rows[0].password_enc).not.toContain('hunter2');
  });

  it('keeps the saved password when none is sent, and removes it on empty', async () => {
    const { password: _omit, ...withoutPassword } = valid;
    void _omit;
    expect(
      (await put({ ...withoutPassword, fromName: 'Acme Ltd' }).expect(200))
        .body,
    ).toMatchObject({ hasPassword: true, fromName: 'Acme Ltd' });
    expect(
      (await put({ ...valid, password: '' }).expect(200)).body.hasPassword,
    ).toBe(false);
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM "${tenant.schemaName}".nt_smtp_configs`,
    );
    expect(rows[0].n).toBe(1);
  });

  it('reports a failed test send instead of throwing', async () => {
    await put({ ...valid, host: 'smtp.invalid' }).expect(400);
    const res = await auth(api().post('/api/v1/notifications/smtp/test'))
      .send({ to: 'client@example.com' })
      .expect(201);
    expect(res.body.ok).toBe(false);
    expect(typeof res.body.error).toBe('string');
  }, 60_000);

  it('refuses a request with no login', async () => {
    await api()
      .put('/api/v1/notifications/smtp')
      .send(valid)
      .expect((r) => {
        if (r.status !== 401 && r.status !== 403)
          throw new Error(`expected 401/403, got ${r.status}`);
      });
  });

  it('removes the settings', async () => {
    await auth(api().delete('/api/v1/notifications/smtp')).expect(204);
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM "${tenant.schemaName}".nt_smtp_configs`,
    );
    expect(rows[0].n).toBe(0);
  });
});
