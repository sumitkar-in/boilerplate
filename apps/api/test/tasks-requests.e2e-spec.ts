import type { TaskRequest } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task request queue (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'patch', url: string, as = owner) =>
    server()
      [method](`/api/v1/tasks${url}`)
      .set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const list = async (query = '', as = owner) =>
    (await http('get', `/requests${query}`, as).expect(200)).body as {
      rows: TaskRequest[];
      total: number;
    };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `m-${tenant.slug}@e2e.test`;
    await server()
      .post('/api/v1/auth/users')
      .set('Authorization', `Bearer ${owner}`)
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    member = await login(email, 'MemberPass123!');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('queues a request, and only those running the project decide it, once', async () => {
    const projectId = (
      await http('post', '/projects')
        .send({ name: 'Intake', code: 'IN' })
        .expect(201)
    ).body.id as string;
    await http('patch', `/projects/${projectId}`)
      .send({ visibility: 'open' })
      .expect(200);
    const ask = async (title: string, as = member) =>
      (
        await http('post', '/requests', as)
          .send({ projectId, title, details: 'please' })
          .expect(201)
      ).body.id as string;
    const first = await ask('A new laptop');
    const second = await ask('A second screen');

    expect((await list('', member)).total).toBe(2);
    expect((await list()).total).toBe(0);
    expect((await list(`?projectId=${projectId}&status=new`)).total).toBe(2);

    const accepted = (
      await http('post', `/requests/${first}/accept`).send({}).expect(201)
    ).body as { taskKey: string };
    await http('post', `/requests/${first}/accept`).send({}).expect(409);
    await http('post', `/requests/${second}/decline`).send({}).expect(400);
    await http('post', `/requests/${second}/decline`)
      .send({ note: 'No budget' })
      .expect(201);
    const made = (await http('get', `/by-key/${accepted.taskKey}`).expect(200))
      .body as { title: string; description: string };
    expect(made.title).toBe('A new laptop');
    expect(made.description).toContain('Requested by m-');

    const mine = (await list('', member)).rows;
    expect(mine.find((r) => r.id === second)).toMatchObject({
      status: 'declined',
      note: 'No budget',
    });

    await http('patch', `/projects/${projectId}`)
      .send({ visibility: 'private' })
      .expect(200);
    const third = await ask('Owner asks', owner);
    await http('get', `/requests?projectId=${projectId}`, member).expect(404);
    await http('post', `/requests/${third}/accept`, member)
      .send({})
      .expect(404);
    await http('post', '/requests', member)
      .send({ projectId, title: 'x' })
      .expect(404);
    // Their own request stays listed, but the task made from it is no longer theirs to open.
    expect(
      (await list('', member)).rows.find((r) => r.id === first)!.taskKey,
    ).toBeNull();
  });
});
