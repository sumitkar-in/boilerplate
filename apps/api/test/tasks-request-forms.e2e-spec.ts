import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';
import { taskFormLimits } from '../src/core/config/task-form.config';

describe('Task request forms (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    url: string,
    as = owner,
  ) =>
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

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    other = await provisionTestTenant({ features: ['tasks'] });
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
    await teardownTestTenant(other);
    await app.close();
  });

  it('takes requests from members and, through a secret link, from anyone', async () => {
    const projectId = (
      await http('post', '/projects')
        .send({ name: 'Front desk', code: 'FD', visibility: 'private' })
        .expect(201)
    ).body.id as string;
    const body = {
      name: 'Repairs',
      questions: [{ label: 'Which room?', required: true }],
    };
    await http('post', `/projects/${projectId}/forms`, member)
      .send(body)
      .expect(404);
    const { id } = (
      await http('post', `/projects/${projectId}/forms`).send(body).expect(201)
    ).body as { id: string };

    // Members fill it in though the project is closed to them.
    await http('post', `/forms/${id}/submit`, member)
      .send({ title: 'Broken lamp' })
      .expect(400);
    await http('post', `/forms/${id}/submit`, member)
      .send({ title: 'Broken lamp', answers: ['12'] })
      .expect(201);

    const { path } = (await http('post', `/forms/${id}/link`).expect(201))
      .body as { path: string };
    const [, , rest] = path.split('/');
    const [slug, token] = rest.split('#');
    const base = `/api/v1/public/task-forms/${slug}`;
    const open = `${base}/submit`;
    const see = (at = base, secret = token) =>
      server().post(`${at}/view`).send({ token: secret });
    const shown = (await see().expect(200)).body as object;
    expect(Object.keys(shown).sort()).toEqual(['intro', 'name', 'questions']);
    const send = {
      token,
      title: 'Leaking tap',
      answers: ['3'],
      name: 'Visitor',
      email: 'visitor@example.test',
    };
    await server()
      .post(open)
      .send({ ...send, email: 'nope' })
      .expect(400);
    await server()
      .post(open)
      .send({ ...send, projectId })
      .expect(400);
    expect((await server().post(open).send(send).expect(201)).body).toEqual({
      received: true,
    });

    const queue = (
      await http('get', `/requests?projectId=${projectId}`).expect(200)
    ).body as { rows: { title: string; requesterName: string }[] };
    expect(queue.rows.map((r) => r.title).sort()).toEqual([
      'Broken lamp',
      'Leaking tap',
    ]);
    expect(queue.rows.map((r) => r.requesterName)).toContain(
      'Visitor (visitor@example.test)',
    );

    // Another tenant, a wrong link, a disabled form and a withdrawn link all look the same.
    await see(`/api/v1/public/task-forms/${other.slug}`).expect(404);
    await see(base, 'x'.repeat(43)).expect(404);
    await http('put', `/forms/${id}`)
      .send({ ...body, enabled: false })
      .expect(200);
    await see().expect(404);
    await server().post(open).send(send).expect(404);
    await http('put', `/forms/${id}`)
      .send({ ...body, enabled: true })
      .expect(200);
    await see().expect(200);
    await http('delete', `/forms/${id}/link`).expect(200);
    await see().expect(404);

    // A form holds only so many undecided requests from strangers.
    const second = (
      (await http('post', `/forms/${id}/link`).expect(201)).body as {
        path: string;
      }
    ).path.split('#')[1];
    process.env.TASKS_FORM_PENDING_LIMIT = '1';
    await server()
      .post(open)
      .send({ ...send, token: second })
      .expect(429);
    delete process.env.TASKS_FORM_PENDING_LIMIT;

    // And one address may only call so often, whatever link it tries.
    for (const [at, payload] of [
      [`${base}/view`, { token: second }],
      [open, { ...send, token: second }],
    ] as const) {
      let last = 0;
      for (let i = 0; i <= taskFormLimits().perMinute && last !== 429; i += 1)
        last = (await server().post(at).send(payload)).status;
      expect(last).toBe(429);
    }
  });
});
