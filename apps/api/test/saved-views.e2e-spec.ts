import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Saved views (e2e)', () => {
  let app: INestApplication<App>;
  const tenants: TestTenant[] = [];
  const api = () => request(app.getHttpServer());
  const login = async (slug: string, email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const as = (token: string) => ({
    get: (url: string) =>
      api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`),
    post: (url: string, body: object) =>
      api()
        .post(`/api/v1${url}`)
        .set('Authorization', `Bearer ${token}`)
        .send(body),
    del: (url: string) =>
      api().delete(`/api/v1${url}`).set('Authorization', `Bearer ${token}`),
  });
  let owner: string;
  let viewer: string;
  let stranger: string;
  const view = {
    viewKey: 'accounting.drafts',
    name: 'Waiting',
    state: { status: 'submitted' },
  };
  const list = async (token: string) =>
    (await as(token).get('/saved-views?viewKey=accounting.drafts').expect(200))
      .body as Array<{ id: string; name: string; state: object }>;

  beforeAll(async () => {
    app = await createTestApp();
    for (let i = 0; i < 2; i += 1)
      tenants.push(await provisionTestTenant({ features: ['accounting'] }));
    const [a, b] = tenants;
    owner = await login(a.slug, a.ownerEmail, a.ownerPassword);
    stranger = await login(b.slug, b.ownerEmail, b.ownerPassword);
    const email = `viewer-${a.slug}@e2e.test`;
    const password = 'E2eUserPassw0rd!';
    await as(owner)
      .post('/auth/users', { email, role: 'viewer', password })
      .expect(201);
    viewer = await login(a.slug, email, password);
  });
  afterAll(async () => {
    for (const t of tenants) await teardownTestTenant(t);
    await app.close();
  });

  it('keeps one per name and replaces it on saving again', async () => {
    await as(owner).post('/saved-views', view).expect(201);
    await as(owner)
      .post('/saved-views', { ...view, name: 'waiting', state: { status: '' } })
      .expect(201);
    const rows = await list(owner);
    expect(rows).toHaveLength(1);
    expect(rows[0].state).toEqual({ status: '' });
  });

  it('is private to its maker, in one tenant', async () => {
    const [mine] = await list(owner);
    expect(await list(viewer)).toEqual([]);
    expect(await list(stranger)).toEqual([]);
    await as(viewer).del(`/saved-views/${mine.id}`).expect(404);
    await as(stranger).del(`/saved-views/${mine.id}`).expect(404);
    await as(viewer).post('/saved-views', view).expect(201);
    await as(owner).del(`/saved-views/${mine.id}`).expect(200);
    expect(await list(viewer)).toHaveLength(1);
  });

  it('refuses a bad key and an oversized state', async () => {
    await as(owner)
      .post('/saved-views', { ...view, viewKey: 'Bad Key' })
      .expect(400);
    await as(owner)
      .post('/saved-views', { ...view, state: { q: 'x'.repeat(9000) } })
      .expect(400);
  });
});
