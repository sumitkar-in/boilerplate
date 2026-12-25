import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task clone, archive, move, checklist and hierarchy (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let projectId: string;

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    as = token,
  ) =>
    server()
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${as}`);
  const login = async (t: TestTenant) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
  const project = async (code: string) =>
    (await http('post', '/projects').send({ name: code, code }).expect(201))
      .body.id as string;
  const newTask = async (extra: object = {}) =>
    (
      await http('post', '')
        .send({ projectId, title: 'T', ...extra })
        .expect(201)
    ).body as { id: string; status: string; title: string };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    other = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant);
    otherToken = await login(other);
    projectId = await project('ITM');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('keeps a checklist and copies it unticked with the task', async () => {
    const source = await newTask({ title: 'Release', priority: 'high' });
    const item = await http('post', `/${source.id}/checklist`)
      .send({ title: 'Tag' })
      .expect(201);
    await http('patch', `/${source.id}/checklist/${item.body.id}`)
      .send({ done: true })
      .expect(200);
    const copy = await http('post', `/${source.id}/clone`).expect(201);
    expect(copy.body).toMatchObject({
      title: 'Release (copy)',
      priority: 'high',
      status: 'todo',
    });
    const detail = await http('get', `/${copy.body.id}`).expect(200);
    expect(detail.body.checklist).toMatchObject([
      { title: 'Tag', done: false },
    ]);
    await http('post', `/${source.id}/clone`, otherToken).expect(404);
    await http('post', `/${source.id}/checklist`, otherToken)
      .send({ title: 'x' })
      .expect(404);
    await http('delete', `/${source.id}/checklist/${item.body.id}`).expect(200);
  });

  it('leaves archived tasks out of lists until asked, and brings them back', async () => {
    const row = await newTask({ title: 'Old news' });
    await http('post', `/${row.id}/archive`).expect(201);
    const current = await http('get', '?search=Old%20news').expect(200);
    expect(current.body.total).toBe(0);
    const archived = await http(
      'get',
      '?search=Old%20news&archived=true',
    ).expect(200);
    expect(archived.body.total).toBe(1);
    await http('post', `/${row.id}/restore`).expect(201);
    expect(
      (await http('get', '?search=Old%20news').expect(200)).body.total,
    ).toBe(1);
  });

  it('moves a task to another project', async () => {
    const row = await newTask();
    const target = await project('DST');
    const moved = await http('patch', `/${row.id}`)
      .send({ projectId: target })
      .expect(200);
    expect(moved.body.projectId).toBe(target);
  });

  it('keeps the hierarchy in order', async () => {
    const goal = await newTask({ type: 'goal' });
    const epic = await newTask({ type: 'epic', parentId: goal.id });
    const story = await newTask({ type: 'story', parentId: epic.id });
    const sub = await newTask({ type: 'subtask', parentId: story.id });
    await http('post', '')
      .send({ projectId, title: 'x', type: 'epic', parentId: story.id })
      .expect(409);
    await http('post', '')
      .send({ projectId, title: 'x', parentId: sub.id })
      .expect(409);
    await http('patch', `/${goal.id}`).send({ parentId: epic.id }).expect(409);
    await http('patch', `/${epic.id}`).send({ type: 'subtask' }).expect(409);
    await http('patch', `/${story.id}`).send({ type: 'goal' }).expect(409);
  });
});
