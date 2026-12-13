import { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting period lock approval (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let checker: string;
  let member: string;
  const api = () => request(app.getHttpServer());
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const get = (url: string, token = owner) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}, token = owner) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const put = (url: string, body: object, token = owner) =>
    api()
      .put(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const state = async (token = owner) =>
    (await get('/accounting/periods', token).expect(200)).body;
  const addUser = async (role: string) => {
    const email = `${role}-${tenant.slug}@e2e.test`;
    const password = 'E2eUserPassw0rd!';
    await post('/auth/users', { email, role, password }).expect(201);
    return login(email, password);
  };
  const ask = async (lockedThrough: string | null, reason = 'closing') =>
    (
      await put('/accounting/periods/lock', { lockedThrough, reason }).expect(
        200,
      )
    ).body.pendingRequestId as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    checker = await addUser('admin');
    member = await addUser('member');
    await post('/accounting/chart/seed-default').expect(201);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('applies changes directly while approval is off', async () => {
    expect((await state()).approvalRequired).toBe(false);
    const res = await put('/accounting/periods/lock', {
      lockedThrough: '2025-03-31',
    }).expect(200);
    expect(res.body).toEqual({ lockedThrough: '2025-03-31' });
  });

  it('holds a change until a second person approves it', async () => {
    await put('/accounting/periods/approval', { required: true }).expect(200);
    const id = await ask('2025-06-30');
    expect((await state()).lockedThrough).toBe('2025-03-31');
    // one open through-date request at a time
    await put('/accounting/periods/lock', {
      lockedThrough: '2025-09-30',
    }).expect(409);
    await post(`/accounting/periods/requests/${id}/approve`).expect(403);
    await post(`/accounting/periods/requests/${id}/approve`, {}, member).expect(
      403,
    );
    await post(
      `/accounting/periods/requests/${id}/approve`,
      {},
      checker,
    ).expect(200);
    const after = await state();
    expect(after.lockedThrough).toBe('2025-06-30');
    expect(after.requests[0].status).toBe('approved');
    await post(
      `/accounting/periods/requests/${id}/approve`,
      {},
      checker,
    ).expect(409);
  });

  it('rejects with a note and cancels only your own', async () => {
    const first = await ask('2025-09-30');
    await post(
      `/accounting/periods/requests/${first}/cancel`,
      {},
      checker,
    ).expect(403);
    await post(
      `/accounting/periods/requests/${first}/reject`,
      { note: 'not yet' },
      checker,
    ).expect(200);
    const second = await ask('2025-09-30');
    await post(`/accounting/periods/requests/${second}/cancel`).expect(200);
    expect((await state()).lockedThrough).toBe('2025-06-30');
  });

  it('locks and unlocks a range through approval', async () => {
    const asked = await post('/accounting/periods/ranges', {
      from: '2025-07-01',
      to: '2025-07-31',
    }).expect(201);
    expect((await state()).ranges).toHaveLength(0);
    await post(
      `/accounting/periods/requests/${asked.body.pendingRequestId}/approve`,
      {},
      checker,
    ).expect(200);
    const [range] = (await state()).ranges;
    const unlock = await post(`/accounting/periods/ranges/${range.id}/unlock`, {
      reason: 'late invoice',
    }).expect(200);
    expect((await state()).ranges[0].unlockedAt).toBeNull();
    await post(
      `/accounting/periods/requests/${unlock.body.pendingRequestId}/approve`,
      {},
      checker,
    ).expect(200);
    expect((await state()).ranges[0].unlockedAt).not.toBeNull();
  });

  it('cannot be switched off by one person', async () => {
    const res = await put('/accounting/periods/approval', {
      required: false,
    }).expect(200);
    expect((await state()).approvalRequired).toBe(true);
    await post(
      `/accounting/periods/requests/${res.body.pendingRequestId}/approve`,
      {},
      checker,
    ).expect(200);
    expect((await state()).approvalRequired).toBe(false);
  });

  it('keeps decided requests unchangeable in the database', async () => {
    const tenantDb = app.get(TenantDbService);
    await expect(
      tenantDb.withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (db) => db.execute(sql`DELETE FROM ac_lock_change_requests`),
      ),
    ).rejects.toThrow();
  });
});
