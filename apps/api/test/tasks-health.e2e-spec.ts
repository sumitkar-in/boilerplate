import { INestApplication } from '@nestjs/common';
import type { TaskProjectUpdates } from '@boilerplate/contracts';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task project status updates (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';
  let path = '';
  let projectId = '';

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'put' | 'patch',
    url: string,
    as = owner,
  ) => server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const read = async (as = owner) =>
    (await http('get', path, as).expect(200)).body as TaskProjectUpdates;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `m-${tenant.slug}@e2e.test`;
    await http('post', '/auth/users')
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    member = await login(email, 'MemberPass123!');
    projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Health', code: 'HL' })
        .expect(201)
    ).body.id;
    path = `/tasks/projects/${projectId}/updates`;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('lets managers post and everyone on the project read, newest first', async () => {
    await http('post', path)
      .send({ health: 'on_track', body: 'Started' })
      .expect(201);
    await http('post', path)
      .send({ health: 'at_risk', body: 'Slipping' })
      .expect(201);
    await http('post', path).send({ health: 'fine', body: 'x' }).expect(400);
    await http('post', path)
      .send({ health: 'on_track', body: '  ' })
      .expect(400);
    await http('patch', `/tasks/projects/${projectId}`)
      .send({ visibility: 'private' })
      .expect(200);
    await http('get', path, member).expect(404);

    const userId = (
      JSON.parse(Buffer.from(member.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await http('put', `/tasks/projects/${projectId}/members`)
      .send({ userId, role: 'viewer' })
      .expect(200);
    const seen = await read(member);
    expect(seen.canPost).toBe(false);
    expect(seen.rows.map((r) => r.health)).toEqual(['at_risk', 'on_track']);
    expect((await read()).canPost).toBe(true);
    await http('post', path, member)
      .send({ health: 'off_track', body: 'no' })
      .expect(403);
  });
});
