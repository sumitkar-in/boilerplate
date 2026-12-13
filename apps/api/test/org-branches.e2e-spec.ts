import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Org branches (e2e)', () => {
  let app: INestApplication<App>;
  let a: TestTenant;
  let b: TestTenant;
  const tokens: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const as = (who: string, tenant: TestTenant) => ({
    get: (url: string) =>
      api()
        .get(`/api/v1${url}`)
        .set('x-tenant-id', tenant.slug)
        .set('Authorization', `Bearer ${tokens[who]}`),
    post: (url: string, body: object = {}) =>
      api()
        .post(`/api/v1${url}`)
        .set('x-tenant-id', tenant.slug)
        .set('Authorization', `Bearer ${tokens[who]}`)
        .send(body),
    patch: (url: string, body: object) =>
      api()
        .patch(`/api/v1${url}`)
        .set('x-tenant-id', tenant.slug)
        .set('Authorization', `Bearer ${tokens[who]}`)
        .send(body),
    del: (url: string) =>
      api()
        .delete(`/api/v1${url}`)
        .set('x-tenant-id', tenant.slug)
        .set('Authorization', `Bearer ${tokens[who]}`),
  });
  const login = async (tenant: TestTenant, email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  beforeAll(async () => {
    app = await createTestApp();
    // No features at all: branches are core and must work for every tenant.
    a = await provisionTestTenant({ features: [] });
    b = await provisionTestTenant({ features: [] });
    tokens.owner = await login(a, a.ownerEmail, a.ownerPassword);
    tokens.ownerB = await login(b, b.ownerEmail, b.ownerPassword);
    for (const role of ['member', 'viewer']) {
      const email = `${role}-${a.slug}@e2e.test`;
      await as('owner', a)
        .post('/auth/users', { email, role, password: 'E2ePassw0rd!Aa1' })
        .expect(201);
      tokens[role] = await login(a, email, 'E2ePassw0rd!Aa1');
    }
  });
  afterAll(async () => {
    await teardownTestTenant(a);
    await teardownTestTenant(b);
    await app.close();
  });

  let id: string;

  it('lets an admin create a branch, with no feature enabled', async () => {
    const res = await as('owner', a)
      .post('/org/branches', {
        code: 'BLR-01',
        name: 'Bengaluru',
        address: 'MG Road',
        taxRegistrationRef: 'REG-1',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      code: 'BLR-01',
      name: 'Bengaluru',
      isActive: true,
    });
    id = res.body.id;
  });

  it('keeps codes unique ignoring case and rejects bad codes and unknown keys', async () => {
    await as('owner', a)
      .post('/org/branches', { code: 'blr-01', name: 'Dup' })
      .expect(409);
    await as('owner', a)
      .post('/org/branches', { code: 'bad code', name: 'X' })
      .expect(400);
    await as('owner', a)
      .post('/org/branches', { code: 'MUM-01', name: '' })
      .expect(400);
    // Unknown keys are refused, not silently dropped: isActive is not a create field.
    await as('owner', a)
      .post('/org/branches', {
        code: 'MUM-01',
        name: 'Mumbai',
        isActive: false,
      })
      .expect(400);
    await as('owner', a)
      .post('/org/branches', { code: 'MUM-01', name: 'Mumbai' })
      .expect(201);
  });

  it('updates fields but never the code; deactivates instead of deleting', async () => {
    await as('owner', a)
      .patch(`/org/branches/${id}`, { code: 'CHANGED' })
      .expect(400); // the code is fixed after creation
    const res = await as('owner', a)
      .patch(`/org/branches/${id}`, { name: 'Bengaluru HQ', isActive: false })
      .expect(200);
    expect(res.body).toMatchObject({
      code: 'BLR-01',
      name: 'Bengaluru HQ',
      isActive: false,
    });
    await as('owner', a).del(`/org/branches/${id}`).expect(404);
  });

  it('lists with search and paging', async () => {
    const res = await as('owner', a)
      .get('/org/branches?search=mum')
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.rows[0].code).toBe('MUM-01');
  });

  it('lets members and viewers read but not write', async () => {
    for (const who of ['member', 'viewer']) {
      await as(who, a).get('/org/branches').expect(200);
      await as(who, a)
        .post('/org/branches', { code: 'X1', name: 'No' })
        .expect(403);
      await as(who, a).patch(`/org/branches/${id}`, { name: 'No' }).expect(403);
    }
  });

  it('isolates tenants', async () => {
    // Only its own default branch.
    expect(
      (await as('ownerB', b).get('/org/branches').expect(200)).body.rows.map(
        (r: { code: string }) => r.code,
      ),
    ).toEqual(['MAIN']);
    await as('ownerB', b).get(`/org/branches/${id}`).expect(404);
    // The same code is free in another tenant.
    await as('ownerB', b)
      .post('/org/branches', { code: 'BLR-01', name: 'Other tenant' })
      .expect(201);
  });
});
