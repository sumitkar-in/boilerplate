import { INestApplication } from '@nestjs/common';
import type { TaskProjectReport } from '@boilerplate/contracts';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task project reports (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token = '';
  let member = '';
  let projectId = '';

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'patch', path: string, as = token) =>
    server()[method](`/api/v1${path}`).set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const report = async (as = token, query = '') =>
    (
      await http(
        'get',
        `/tasks/projects/${projectId}/reports${query}`,
        as,
      ).expect(200)
    ).body as TaskProjectReport;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `m-${tenant.slug}@e2e.test`;
    await http('post', '/auth/users')
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    member = await login(email, 'MemberPass123!');
    projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Figures', code: 'FG' })
        .expect(201)
    ).body.id;
    const add = async (title: string, body: object = {}) =>
      (
        await http('post', '/tasks')
          .send({ projectId, title, ...body })
          .expect(201)
      ).body.id as string;
    const finished = await add('Done one');
    await add('Late one', { dueDate: '2020-01-01', estimateMinutes: 30 });
    for (const status of ['in_progress', 'done'])
      await http('patch', `/tasks/${finished}`).send({ status }).expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('counts flow, durations and open work', async () => {
    const body = await report();
    expect(body.flow).toHaveLength(30);
    expect(body.flow[29]).toMatchObject({ todo: 1, inProgress: 0, done: 1 });
    expect(body.progress).toEqual({ total: 2, done: 1, overdue: 1 });
    expect(body.lead.count).toBe(1);
    expect(body.cycle.count).toBe(1);
    expect(body.atRisk).toEqual([
      expect.objectContaining({
        title: 'Late one',
        reasons: ['overdue', 'unassigned'],
      }),
    ]);
    expect(body.workload).toEqual([
      {
        employeeId: null,
        name: null,
        open: 1,
        overdue: 1,
        estimateMinutes: 30,
      },
    ]);
  });

  it('counts points finished in a closed sprint', async () => {
    const sprint = (
      await http('post', '/tasks/sprints')
        .send({ projectId, name: 'S1', status: 'active' })
        .expect(201)
    ).body.id;
    const id = (
      await http('post', '/tasks')
        .send({ projectId, title: 'Pointed', sprintId: sprint, storyPoints: 5 })
        .expect(201)
    ).body.id;
    await http('patch', `/tasks/${id}`).send({ status: 'done' }).expect(200);
    expect((await report()).velocity).toEqual([]);
    await http('post', `/tasks/sprints/${sprint}/close`).send({}).expect(201);
    expect((await report()).velocity).toEqual([
      { sprint: 'S1', points: 5, tasks: 1 },
    ]);
  });

  it('does not reveal a blocker the reader may not see', async () => {
    const secret = (
      await http('post', '/tasks/projects')
        .send({ name: 'Secret', code: 'SC', visibility: 'private' })
        .expect(201)
    ).body.id;
    const blocker = (
      await http('post', '/tasks')
        .send({ projectId: secret, title: 'hidden blocker' })
        .expect(201)
    ).body.id;
    const late = (await report()).atRisk.find((r) => r.title === 'Late one')!;
    const found = await http('get', `/tasks/by-key/${late.taskKey}`).expect(
      200,
    );
    await http('post', `/tasks/${blocker}/links`)
      .send({ type: 'blocks', targetTaskId: found.body.id })
      .expect(201);
    const reasons = async (as?: string) =>
      (await report(as)).atRisk.find((r) => r.title === 'Late one')!.reasons;
    expect(await reasons()).toContain('blocked');
    expect(await reasons(member)).not.toContain('blocked');
  });

  it('checks the period and who may read the project', async () => {
    await http('get', `/tasks/projects/${projectId}/reports?days=5000`).expect(
      400,
    );
    expect((await report(token, '?days=7')).flow).toHaveLength(7);
    await http('patch', `/tasks/projects/${projectId}`)
      .send({ visibility: 'private' })
      .expect(200);
    await http('get', `/tasks/projects/${projectId}/reports`, member).expect(
      404,
    );
  });
});
