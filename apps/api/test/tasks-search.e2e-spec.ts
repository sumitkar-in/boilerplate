import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task search and query language (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';
  let opened = '';

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'patch', url: string, as = owner) =>
    server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const find = async (q: string, as = owner) =>
    (
      (
        await http(
          'get',
          `/tasks?limit=50&q=${encodeURIComponent(q)}`,
          as,
        ).expect(200)
      ).body.rows as Array<{ title: string }>
    )
      .map((r) => r.title)
      .sort();

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `m-${tenant.slug}@e2e.test`;
    await http('post', '/auth/users')
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    member = await login(email, 'MemberPass123!');
    const project = async (code: string, visibility: string) =>
      (
        await http('post', '/tasks/projects')
          .send({ name: code, code, visibility })
          .expect(201)
      ).body.id as string;
    const open = await project('OPN', 'open');
    opened = open;
    const secret = await project('SEC', 'private');
    const add = (projectId: string, title: string, body: object = {}) =>
      http('post', '/tasks')
        .send({ projectId, title, ...body })
        .expect(201);
    await add(open, 'Login page', {
      priority: 'high',
      labels: ['big ui'],
      dueDate: '2020-01-01',
    });
    await add(open, '100% coverage', { type: 'bug' });
    await add(secret, 'Login audit');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('searches across projects, within what the reader may see', async () => {
    expect(await find('login')).toEqual(['Login audit', 'Login page']);
    expect(await find('login', member)).toEqual(['Login page']);
    expect(await find('project:sec', member)).toEqual([]);
  });

  it('filters by the fields, including their negation', async () => {
    expect(await find('priority:high label:"big ui" is:overdue')).toEqual([
      'Login page',
    ]);
    expect(await find('type:bug,story')).toEqual(['100% coverage']);
    expect(await find('project:opn -due<2021-01-01')).toEqual([
      '100% coverage',
    ]);
    expect(await find('-login is:open')).toEqual(['100% coverage']);
    // Wildcards are ordinary characters.
    expect(await find('100%')).toEqual(['100% coverage']);
    expect(await find('%')).toEqual(['100% coverage']);
    expect(await find('_')).toEqual([]);
  });

  it('takes today from the tenant time zone', async () => {
    // Fourteen hours ahead of UTC and twelve behind: their calendar dates always differ.
    const dayIn = (timeZone: string) =>
      new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
    const behind = dayIn('Etc/GMT+12');
    await http('post', '/tasks')
      .send({
        projectId: opened,
        title: 'Due on the western date',
        dueDate: behind,
      })
      .expect(201);
    const lateIn = async (timezone: string) => {
      await http('patch', '/tenants/settings')
        .send({ settings: { general: { timezone } } })
        .expect((r) => {
          if (r.status !== 200) throw new Error(JSON.stringify(r.body));
        });
      return (await find('is:overdue')).includes('Due on the western date');
    };
    expect(await lateIn('Etc/GMT+12')).toBe(false);
    expect(await lateIn('Pacific/Kiritimati')).toBe(true);
  });

  it('refuses what it does not understand', async () => {
    const answer = await http('get', '/tasks?q=owner:me').expect(400);
    expect(answer.body.message).toContain('owner');
  });
});
