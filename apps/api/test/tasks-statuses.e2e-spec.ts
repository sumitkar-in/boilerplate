import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Status = { id: string; key: string; name: string; category: string };

describe('Task statuses (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let projectId: string;

  const http = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    as = token,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${as}`);
  const login = async (t: TestTenant) =>
    (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
  const statuses = async (): Promise<Status[]> =>
    (await http('get', `/statuses?projectId=${projectId}`).expect(200)).body;
  const byKey = async (key: string) =>
    (await statuses()).find((s) => s.key === key)!;
  const newTask = async (extra: object = {}) =>
    (
      await http('post', '')
        .send({ projectId, title: 'T', ...extra })
        .expect(201)
    ).body as { id: string; status: string; completedAt: string | null };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    other = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant);
    otherToken = await login(other);
    projectId = (
      await http('post', '/projects')
        .send({ name: 'Flow', code: 'FLW' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('starts a project with the five default statuses', async () => {
    expect((await statuses()).map((s) => s.key)).toEqual([
      'backlog',
      'todo',
      'in_progress',
      'review',
      'done',
    ]);
    expect((await newTask()).status).toBe('todo');
  });

  it('takes a new status and treats its done category as done', async () => {
    const shipped = (
      await http('post', '/statuses')
        .send({ projectId, name: 'Shipped', category: 'done' })
        .expect(201)
    ).body as Status;
    const t = await newTask({ status: shipped.key });
    expect(t.completedAt).not.toBeNull();
    await http('post', '')
      .send({ projectId, title: 'x', status: 'nope' })
      .expect(400);
  });

  it('allows only the listed transitions', async () => {
    const todo = await byKey('todo');
    await http('patch', `/statuses/${todo.id}`)
      .send({ allowedTo: ['in_progress'] })
      .expect(200);
    const t = await newTask();
    await http('patch', `/${t.id}`).send({ status: 'done' }).expect(409);
    await http('patch', `/${t.id}`).send({ status: 'in_progress' }).expect(200);
    await http('patch', `/statuses/${todo.id}`)
      .send({ allowedTo: null })
      .expect(200);
  });

  it('asks for what the status requires, blockers included', async () => {
    const review = await byKey('review');
    await http('patch', `/statuses/${review.id}`)
      .send({ requirements: ['description', 'blockersDone'] })
      .expect(200);
    const blocker = await newTask();
    const t = await newTask();
    await http('patch', `/${t.id}`).send({ status: 'review' }).expect(409);
    await http('post', `/${blocker.id}/links`)
      .send({ targetTaskId: t.id, type: 'blocks' })
      .expect(201);
    await http('patch', `/${t.id}`)
      .send({ status: 'review', description: 'ready' })
      .expect(409);
    await http('patch', `/${blocker.id}`).send({ status: 'done' }).expect(200);
    await http('patch', `/${t.id}`)
      .send({ status: 'review', description: 'ready' })
      .expect(200);
  });

  it('holds the work-in-progress limit, also against two entries at once', async () => {
    const column = (
      await http('post', '/statuses')
        .send({ projectId, name: 'Narrow', category: 'in_progress' })
        .expect(201)
    ).body as Status;
    await http('patch', `/statuses/${column.id}`)
      .send({ wipLimit: 1 })
      .expect(200);
    const [a, b] = [await newTask(), await newTask()];
    const codes = (
      await Promise.all(
        [a, b].map((t) =>
          http('patch', `/${t.id}`).send({ status: column.key }),
        ),
      )
    ).map((r) => r.status);
    expect(codes.sort()).toEqual([200, 409]);
  });

  it('moves tasks out of a removed status and keeps a start and an end', async () => {
    const backlog = await byKey('backlog');
    await newTask({ status: 'backlog' });
    await http('delete', `/statuses/${backlog.id}`).expect(409);
    const out = await http(
      'delete',
      `/statuses/${backlog.id}?moveTo=todo`,
    ).expect(200);
    expect(out.body.moved).toBe(1);
    const todo = await byKey('todo');
    await http('patch', `/statuses/${todo.id}`)
      .send({ category: 'in_progress' })
      .expect(409);
  });

  it('keeps one company out of another’s statuses', async () => {
    const todo = await byKey('todo');
    const seen = await http(
      'get',
      `/statuses?projectId=${projectId}`,
      otherToken,
    ).expect(200);
    expect(seen.body).toEqual([]);
    await http('patch', `/statuses/${todo.id}`, otherToken)
      .send({ name: 'Mine' })
      .expect(404);
    await http('delete', `/statuses/${todo.id}`, otherToken).expect(404);
  });
});
