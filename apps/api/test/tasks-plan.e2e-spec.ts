import type { TaskPlan } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task baselines and critical path (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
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

  it('finds the path, records a baseline and reports what moved', async () => {
    const projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Plan', code: 'PL' })
        .expect(201)
    ).body.id as string;
    const add = async (title: string, startDate: string, dueDate: string) =>
      (
        await http('post', '/tasks')
          .send({ projectId, title, startDate, dueDate })
          .expect(201)
      ).body.id as string;
    const design = await add('design', '2026-03-01', '2026-03-03');
    const build = await add('build', '2026-03-04', '2026-03-08');
    await add('notes', '2026-03-01', '2026-03-01');
    await http('post', `/tasks/${design}/links`)
      .send({ type: 'blocks', targetTaskId: build })
      .expect(201);
    const base = `/tasks/projects/${projectId}`;
    const read = async (query = '', as = owner) =>
      (await http('get', `${base}/plan${query}`, as).expect(200))
        .body as TaskPlan;

    const first = await read();
    expect(first.critical.map((c) => c.title)).toEqual(['design', 'build']);
    expect(first).toMatchObject({ length: 8, cycle: false, slips: [] });

    const { id } = (
      await http('post', `${base}/baselines`).send({ name: 'v1' }).expect(201)
    ).body as { id: string };
    await http('patch', `/tasks/${build}`)
      .send({ dueDate: '2026-03-10' })
      .expect(200);
    await add('late idea', '2026-03-02', '2026-03-02');
    const after = await read(`?baselineId=${id}`);
    expect(after.addedSince).toBe(1);
    expect(after.slips).toEqual([
      expect.objectContaining({
        title: 'build',
        baselineDue: '2026-03-08',
        due: '2026-03-10',
        slipDays: 2,
      }),
    ]);

    await http('patch', base).send({ visibility: 'private' }).expect(200);
    await http('get', `${base}/plan`, member).expect(404);
    await http('get', `${base}/baselines`, member).expect(404);
    await http('delete', `${base}/baselines/${id}`, member).expect(404);
    await http('delete', `${base}/baselines/${id}`).expect(200);
    await http('get', `${base}/plan?baselineId=${id}`).expect(404);
  });
});
