import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task schedule, roadmap and shared views (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let member: string;
  let otherToken: string;
  let projectId: string;

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'delete', path: string, as = token) =>
    server()[method](`/api/v1${path}`).set('Authorization', `Bearer ${as}`);
  const login = async (t: TestTenant, email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const make = async (extra: object) =>
    (
      await http('post', '/tasks')
        .send({ projectId, title: 'T', ...extra })
        .expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    other = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant, tenant.ownerEmail, tenant.ownerPassword);
    otherToken = await login(other, other.ownerEmail, other.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    const password = 'MemberPass1!';
    const invite = await http('post', '/auth/invites')
      .send({ email, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', tenant.slug)
      .send({
        token: invite.body.inviteToken,
        password,
        fullName: 'A Member',
      })
      .expect(201);
    member = await login(tenant, email, password);
    projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Views', code: 'VW' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('returns the dated tasks of a range with what blocks them', async () => {
    const first = await make({
      startDate: '2027-03-01',
      dueDate: '2027-03-05',
    });
    const second = await make({ dueDate: '2027-03-10' });
    await make({ dueDate: '2027-05-01' });
    await make({});
    await http('post', `/tasks/${first}/links`)
      .send({ targetTaskId: second, type: 'blocks' })
      .expect(201);
    const path = `/tasks/schedule?projectId=${projectId}&from=2027-03-01&to=2027-03-31`;
    const month = await http('get', path).expect(200);
    expect(month.body.rows.map((r: { id: string }) => r.id)).toEqual([
      first,
      second,
    ]);
    expect(month.body.rows[1].blockedBy).toEqual([first]);
    expect((await http('get', path, otherToken).expect(200)).body.rows).toEqual(
      [],
    );
  });

  it('draws epics from their children and hides private ones', async () => {
    const epic = await make({ type: 'epic', title: 'Launch' });
    await make({ parentId: epic, dueDate: '2027-04-02', status: 'done' });
    await make({ parentId: epic, startDate: '2027-04-01' });
    const road = await http('get', '/tasks/roadmap').expect(200);
    expect(road.body).toMatchObject([{ id: epic, total: 2, done: 1 }]);
    expect(road.body[0].startDate).toContain('2027-04-01');
    const secret = (
      await http('post', '/tasks/projects')
        .send({ name: 'Hush', code: 'HSH', visibility: 'private' })
        .expect(201)
    ).body.id;
    await http('post', '/tasks')
      .send({ projectId: secret, title: 'Quiet', type: 'epic' })
      .expect(201);
    expect(
      (await http('get', '/tasks/roadmap', member).expect(200)).body,
    ).toHaveLength(1);
  });

  it('shares a saved view, which only its owner may change', async () => {
    const view = await http('post', '/saved-views')
      .send({
        viewKey: 'tasks.project',
        name: 'Urgent',
        state: { view: 'list' },
        shared: true,
      })
      .expect(201);
    await http('post', '/saved-views')
      .send({ viewKey: 'tasks.project', name: 'Mine', state: {} })
      .expect(201);
    const seen = await http(
      'get',
      '/saved-views?viewKey=tasks.project',
      member,
    ).expect(200);
    expect(seen.body).toMatchObject([{ name: 'Urgent', mine: false }]);
    await http('delete', `/saved-views/${view.body.id}`, member).expect(404);
  });
});
