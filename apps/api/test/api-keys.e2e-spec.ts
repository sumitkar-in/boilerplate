import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiKeysService } from '../src/core/auth/api-keys.service';
import { eq } from 'drizzle-orm';
import { CORE_DB, type CoreDb } from '../src/core/database/database.providers';
import { tenantMemberships } from '../src/core/database/schema/core-schema';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('API keys (e2e)', () => {
  let app: INestApplication;
  let tenant: TestTenant;
  let other: TestTenant;
  let session: string;
  let otherSession: string;

  const api = () => request(app.getHttpServer());
  const login = async (t: TestTenant) => {
    const res = await api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', t.slug)
      .send({ email: t.ownerEmail, password: t.ownerPassword })
      .expect(201);
    return (res.body as { accessToken: string }).accessToken;
  };
  const as = (token: string, method: 'get' | 'post' | 'delete', url: string) =>
    api()[method](`/api/v1${url}`).set('authorization', `Bearer ${token}`);
  const makeKey = async (permissions: string[], token = session) =>
    (
      await as(token, 'post', '/api-keys')
        .send({ name: 'sync', permissions })
        .expect(201)
    ).body as { id: string; key: string };

  beforeAll(async () => {
    app = await createTestApp();
    const features = ['accounting', 'inventory', 'retail'];
    tenant = await provisionTestTenant({ features });
    other = await provisionTestTenant({ features });
    session = await login(tenant);
    otherSession = await login(other);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('reaches only what its permissions name', async () => {
    const { key } = await makeKey(['retail:bills:read']);
    await as(key, 'get', '/retail/bills').expect(200);
    await as(key, 'get', '/retail/reports/saved').expect(403);
    await as(key, 'post', '/retail/bills').send({}).expect(403);
  });

  it('is refused on core and role-gated routes even for an owner', async () => {
    const { key } = await makeKey(['retail:bills:read', 'modules:read']);
    await as(key, 'get', '/api-keys').expect(403);
    await as(key, 'post', '/api-keys')
      .send({ name: 'more', permissions: ['modules:read'] })
      .expect(403);
    await as(key, 'get', '/audit-logs').expect(403);
    await as(key, 'get', '/auth/sessions').expect(403);
    await as(key, 'get', '/tenants/me').expect((res) => {
      expect([403, 404]).toContain(res.status);
    });
  });

  it('cannot be given a permission that does not exist', async () => {
    await as(session, 'post', '/api-keys')
      .send({ name: 'all', permissions: ['*'] })
      .expect(400);
  });

  it('stays inside its own company and stops when revoked', async () => {
    const { id, key } = await makeKey(['retail:bills:read']);
    await as(otherSession, 'delete', `/api-keys/${id}`).expect(404);
    const theirs = await as(otherSession, 'get', '/api-keys').expect(200);
    expect(theirs.body).toEqual([]);
    // The tenant comes from the key; a header naming another company changes nothing.
    await as(key, 'get', '/retail/bills')
      .set('x-tenant-id', other.slug)
      .expect(200);
    await as(session, 'delete', `/api-keys/${id}`).expect(200);
    await as(key, 'get', '/retail/bills').expect(401);
  });

  it('never lists the key or its hash', async () => {
    const { key } = await makeKey(['retail:bills:read']);
    const listed = await as(session, 'get', '/api-keys').expect(200);
    expect(JSON.stringify(listed.body)).not.toContain(key);
    expect(JSON.stringify(listed.body)).not.toContain('keyHash');
  });

  it("stops with its maker: a removed member's key is refused", async () => {
    const { key } = await makeKey(['retail:bills:read']);
    await as(key, 'get', '/retail/bills').expect(200);
    const db = app.get<CoreDb>(CORE_DB);
    const owner = eq(tenantMemberships.tenantId, tenant.tenantId);
    await db
      .update(tenantMemberships)
      .set({ roleKey: 'viewer', role: 'viewer' })
      .where(owner);
    await as(key, 'post', '/retail/bills').send({}).expect(403);
    await db.update(tenantMemberships).set({ status: 'invited' }).where(owner);
    await as(key, 'get', '/retail/bills').expect(401);
    await db
      .update(tenantMemberships)
      .set({ status: 'active', role: 'owner', roleKey: 'owner' })
      .where(owner);
  });

  it('limits the requests of one key per minute', async () => {
    const keys = app.get(ApiKeysService);
    const limit = Number(app.get(ConfigService).get('API_KEY_RATE_LIMIT'));
    const id = randomUUID();
    for (let i = 0; i < limit; i++) await keys.countRequest(id);
    await expect(keys.countRequest(id)).rejects.toThrow('Too many requests');
  });

  it('refuses a past expiry date', async () => {
    await as(session, 'post', '/api-keys')
      .send({
        name: 'old',
        permissions: ['retail:bills:read'],
        expiresAt: '2020-01-01T00:00:00Z',
      })
      .expect(400);
  });
});
