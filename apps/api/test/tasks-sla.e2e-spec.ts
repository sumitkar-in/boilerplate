import type { TaskRequest } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { TaskIntakeService } from '../src/modules/tasks/task-intake.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Request targets (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'put', url: string, as = owner) =>
    server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const inbox = async () =>
    (
      (await http('get', '/notifications/inbox').expect(200)).body as {
        rows: { title: string }[];
      }
    ).rows.map((r) => r.title);
  const sweep = (at: Date) => {
    const context = {
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
      userId: '',
    } as TenantContext;
    return app
      .get(TenantDbService)
      .withTenantDb(context, (db) =>
        app.get(TaskIntakeService).sweep(db, context, at),
      );
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['tasks', 'notifications'],
    });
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

  it('tells managers of arrivals and of each missed target once', async () => {
    const projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Service', code: 'SV' })
        .expect(201)
    ).body.id as string;
    const sla = `/tasks/projects/${projectId}/sla`;
    const closed = (
      await http('post', '/tasks/projects')
        .send({ name: 'Closed', code: 'CL', visibility: 'private' })
        .expect(201)
    ).body.id as string;
    await http('put', `/tasks/projects/${closed}/sla`, member)
      .send({ decisionHours: 1, finishHours: null })
      .expect(404);
    await http('put', sla)
      .send({ decisionHours: 0, finishHours: null })
      .expect(400);
    await http('put', sla)
      .send({ decisionHours: 1, finishHours: 2 })
      .expect(200);
    await http('post', '/tasks/requests', member)
      .send({ projectId, title: 'Fix the door' })
      .expect(201);
    expect(await inbox()).toContain('New request: Fix the door');

    const hours = (n: number) => new Date(Date.now() + n * 3_600_000);
    expect(await sweep(hours(0))).toBe(0);
    expect(await sweep(hours(3))).toBe(2);
    expect(await sweep(hours(3))).toBe(0);
    expect((await inbox()).filter((t) => t.includes('missed'))).toHaveLength(2);
    const [row] = (
      (await http('get', `/tasks/requests?projectId=${projectId}`).expect(200))
        .body as { rows: TaskRequest[] }
    ).rows;
    expect([...row.breaches].sort()).toEqual(['decision', 'finish']);
    expect(row.decisionDueAt).not.toBeNull();
  });
});
