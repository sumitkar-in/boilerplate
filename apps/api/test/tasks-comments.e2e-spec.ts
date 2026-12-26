import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Method = 'get' | 'post' | 'put' | 'delete';
type Comment = {
  id: string;
  body: string;
  parentId: string | null;
  reactions: Array<{ kind: string; count: number; mine: boolean }>;
};

describe('Task comment replies and reactions (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token = '';
  let task = '';
  let other = '';

  const http = (method: Method, path: string) =>
    request(app.getHttpServer())
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${token}`);
  const say = async (body: string, parentId?: string, on = task) =>
    (await http('post', `/${on}/comments`).send({ body, parentId }).expect(201))
      .body as Comment;
  const read = async () =>
    (await http('get', `/${task}`).expect(200)).body.comments as Comment[];

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    const project = (
      await http('post', '/projects')
        .send({ name: 'Talk', code: 'TK' })
        .expect(201)
    ).body.id;
    const add = async (title: string) =>
      (await http('post', '').send({ projectId: project, title }).expect(201))
        .body.id as string;
    task = await add('One');
    other = await add('Two');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps one level of replies, within one task', async () => {
    const root = await say('start');
    const reply = await say('answer', root.id);
    expect(reply.parentId).toBe(root.id);
    expect((await say('again', reply.id)).parentId).toBe(root.id);
    const elsewhere = await say('other', undefined, other);
    await http('post', `/${task}/comments`)
      .send({ body: 'x', parentId: elsewhere.id })
      .expect(404);
    await http('delete', `/${task}/comments/${root.id}`).expect(200);
    const left = await read();
    expect(left.map((c) => c.body)).toEqual(['answer', 'again']);
    expect(left.every((c) => c.parentId === null)).toBe(true);
  });

  it('counts each reaction once per person', async () => {
    const { id } = await say('react to me');
    const on = `/${task}/comments/${id}/reactions/like`;
    await http('put', on).expect(200);
    await http('put', on).expect(200);
    const found = async () =>
      (await read()).find((c) => c.id === id)!.reactions;
    expect(await found()).toEqual([{ kind: 'like', count: 1, mine: true }]);
    await http('put', `/${task}/comments/${id}/reactions/angry`).expect(400);
    await http('put', `/${other}/comments/${id}/reactions/like`).expect(404);
    await http('delete', on).expect(200);
    expect(await found()).toEqual([]);
  });
});
