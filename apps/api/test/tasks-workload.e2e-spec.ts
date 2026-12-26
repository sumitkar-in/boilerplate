import type { TaskWorkload } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task workload (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post', url: string, as = owner) =>
    server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${as}`);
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
    tenant = await provisionTestTenant({ features: ['tasks', 'employees'] });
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

  it('weighs open estimates against capacity, for admins', async () => {
    const employee = (
      await http('post', '/employees')
        .send({ name: 'Ann', phone: '9000000001', email: 'ann@e2e.test' })
        .expect(201)
    ).body.id as string;
    const projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Load', code: 'LD' })
        .expect(201)
    ).body.id as string;
    // A Monday to Friday far enough ahead that today cannot fall inside it.
    await http('post', '/tasks')
      .send({
        projectId,
        title: 'big',
        primaryAssigneeId: employee,
        estimateMinutes: 3000,
        startDate: '2031-03-03',
        dueDate: '2031-03-07',
      })
      .expect(201);
    const got = (
      await http('get', '/tasks/workload?from=2031-03-05&weeks=2').expect(200)
    ).body as TaskWorkload;
    expect(got.weeks).toEqual(['2031-03-03', '2031-03-10']);
    expect(got.people).toEqual([
      expect.objectContaining({
        name: 'Ann',
        weeks: [
          { capacity: 40, planned: 50 },
          { capacity: 40, planned: 0 },
        ],
      }),
    ]);
    await http('get', '/tasks/workload', member).expect(403);
    await http('get', '/tasks/workload?weeks=99').expect(400);
  });
});
