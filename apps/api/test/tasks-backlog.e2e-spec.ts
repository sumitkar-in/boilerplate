import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task backlog ranking (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token = '';
  let projectId = '';
  const ids: Record<string, string> = {};

  const http = (method: 'get' | 'post' | 'put', url: string) =>
    request(app.getHttpServer())
      [method](`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`);
  const order = async () =>
    (
      (
        await http(
          'get',
          `/tasks?projectId=${projectId}&sortBy=backlogRank&sortDir=asc`,
        ).expect(200)
      ).body.rows as Array<{ title: string }>
    )
      .map((r) => r.title)
      .join('');
  const rank = (title: string, after?: string, before?: string) =>
    http('put', `/tasks/${ids[title]}/rank`).send({
      ...(after ? { afterId: ids[after] } : {}),
      ...(before ? { beforeId: ids[before] } : {}),
    });
  const add = async (project: string, title: string) => {
    ids[title] = (
      await http('post', '/tasks')
        .send({ projectId: project, title })
        .expect(201)
    ).body.id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    const project = async (code: string) =>
      (
        await http('post', '/tasks/projects')
          .send({ name: code, code })
          .expect(201)
      ).body.id as string;
    projectId = await project('BK');
    for (const title of ['a', 'b', 'c']) await add(projectId, title);
    await add(await project('OT'), 'z');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps new tasks at the bottom and moves them between neighbours', async () => {
    expect(await order()).toBe('abc');
    await rank('c', undefined, 'a').expect(200);
    expect(await order()).toBe('cab');
    await rank('c', 'a', 'b').expect(200);
    expect(await order()).toBe('acb');
    await rank('a', 'b').expect(200);
    expect(await order()).toBe('cba');
  });

  it('survives more moves into one gap than the numbers can halve', async () => {
    // Alternately squeeze two tasks in under c, halving the gap each time.
    for (let i = 0; i < 70; i += 1) {
      const [moving, other] = i % 2 ? ['a', 'b'] : ['b', 'a'];
      await rank(moving, 'c', other).expect(200);
    }
    expect(await order()).toBe('cab');
  });

  it('refuses another project, itself and no neighbour', async () => {
    await rank('a', 'z').expect(400);
    await rank('a', 'a').expect(400);
    await rank('a').expect(400);
  });
});
