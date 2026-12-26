import type { TaskKeyResult } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Goal key results (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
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

  it('measures a goal and shows it on the roadmap, within access', async () => {
    const projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Goals', code: 'GL' })
        .expect(201)
    ).body.id as string;
    const add = async (type: string) =>
      (
        await http('post', '/tasks')
          .send({ projectId, title: type, type })
          .expect(201)
      ).body.id as string;
    const goal = await add('goal');
    const path = `/tasks/${goal}/key-results`;
    const body = { title: 'Signups', start: 0, target: 200, current: 50 };
    await http('post', `/tasks/${await add('task')}/key-results`)
      .send(body)
      .expect(409);
    const { id } = (await http('post', path).send(body).expect(201)).body as {
      id: string;
    };
    await http('put', `${path}/${id}`)
      .send({ ...body, current: 100 })
      .expect(200);
    const listed = (await http('get', path).expect(200))
      .body as TaskKeyResult[];
    expect(listed[0]).toMatchObject({ current: 100, percent: 50 });
    const roadmap = (await http('get', '/tasks/roadmap').expect(200)).body as {
      id: string;
      keyResultPercent: number | null;
    }[];
    expect(roadmap.find((r) => r.id === goal)!.keyResultPercent).toBe(50);

    await http('patch', `/tasks/projects/${projectId}`)
      .send({ visibility: 'private' })
      .expect(200);
    await http('get', path, member).expect(404);
    await http('delete', `${path}/${id}`, member).expect(404);
    await http('delete', `${path}/${id}`).expect(200);
  });
});
