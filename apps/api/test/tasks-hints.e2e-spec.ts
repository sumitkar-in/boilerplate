import type { TaskHints } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task duplicate and suggestion hints (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'patch', url: string, as = owner) =>
    server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `m-${tenant.slug}@e2e.test`;
    await http('post', '/auth/users')
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    member = await login(email, 'MemberPass123!');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('warns of likely duplicates and learns a priority, within access', async () => {
    const projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Hints', code: 'HN' })
        .expect(201)
    ).body.id as string;
    for (const title of ['Login page broken', 'Login page slow'])
      await http('post', '/tasks')
        .send({ projectId, title, priority: 'urgent' })
        .expect(201);
    const url = `/tasks/hints?projectId=${projectId}&title=${encodeURIComponent('Broken login page')}`;
    const got = (await http('get', url).expect(200)).body as TaskHints;
    expect(got.similar.map((s) => s.title)).toEqual(['Login page broken']);
    expect(got.suggestion).toMatchObject({ priority: 'urgent', basedOn: 2 });

    await http('patch', `/tasks/projects/${projectId}`)
      .send({ visibility: 'private' })
      .expect(200);
    await http('get', url, member).expect(404);
  });
});
