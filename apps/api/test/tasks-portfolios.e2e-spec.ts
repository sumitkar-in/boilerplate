import type { TaskPortfolio } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task portfolios (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'put' | 'delete',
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
  const list = async (as = owner) =>
    (await http('get', '/tasks/portfolios', as).expect(200))
      .body as TaskPortfolio[];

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

  it('rolls up only what the reader may see, and admins manage it', async () => {
    const project = async (code: string, visibility: string) =>
      (
        await http('post', '/tasks/projects')
          .send({ name: code, code, visibility })
          .expect(201)
      ).body.id as string;
    const open = await project('OPN', 'open');
    const secret = await project('SEC', 'private');
    await http('post', '/tasks')
      .send({ projectId: open, title: 'late', dueDate: '2020-01-01' })
      .expect(201);
    await http('post', `/tasks/projects/${open}/updates`)
      .send({ health: 'at_risk', body: 'Late' })
      .expect(201);
    const body = { name: 'Programme', projectIds: [open, secret] };
    await http('post', '/tasks/portfolios', member).send(body).expect(403);
    const { id } = (
      await http('post', '/tasks/portfolios').send(body).expect(201)
    ).body as { id: string };
    await http('post', '/tasks/portfolios').send(body).expect(409);

    const [all] = await list();
    expect(all.projects.map((p) => p.code)).toEqual(['OPN', 'SEC']);
    expect(all.projects[0]).toMatchObject({
      health: 'at_risk',
      total: 1,
      done: 0,
      overdue: 1,
    });
    const [some] = await list(member);
    expect(some.projects.map((p) => p.code)).toEqual(['OPN']);

    await http('put', `/tasks/portfolios/${id}`, member).send(body).expect(403);
    await http('put', `/tasks/portfolios/${id}`)
      .send({
        ...body,
        projectIds: ['00000000-0000-4000-8000-000000000000'],
      })
      .expect(400);
    expect((await list())[0].projects).toHaveLength(2);
    await http('delete', `/tasks/portfolios/${id}`, member).expect(403);
    await http('delete', `/tasks/portfolios/${id}`).expect(200);
    expect(await list()).toEqual([]);
  });
});
