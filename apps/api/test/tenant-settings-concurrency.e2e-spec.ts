import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Tenant settings saves at the same time (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const patch = (body: object) =>
    api()
      .patch('/api/v1/tenants/settings')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: [] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps both changes when two sections are saved together', async () => {
    const results = await Promise.all([
      patch({ settings: { data: { retentionDays: 90 } } }),
      patch({ settings: { navigation: { showSearch: false } } }),
      patch({ settings: { security: { sessionTimeoutMinutes: 45 } } }),
    ]);
    results.forEach((r) => expect(r.status).toBe(200));
    const saved = (
      await api()
        .get('/api/v1/tenants/settings')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
    ).body.settings;
    expect(saved.data.retentionDays).toBe(90);
    expect(saved.navigation.showSearch).toBe(false);
    expect(saved.security.sessionTimeoutMinutes).toBe(45);
  });
});
