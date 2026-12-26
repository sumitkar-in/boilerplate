import { TaskExportSchedulesService } from '../src/modules/tasks/task-export-schedules.service';
import { TenantClock } from '../src/core/tenants/tenant-clock';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CORE_DB } from '../src/core/database/database.providers';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { TaskRecurrenceProcessor } from '../src/modules/tasks/cron/task-recurrence.processor';
import { taskRecurrence } from '../src/modules/tasks/entities/task-recurrence';
import { TasksService } from '../src/modules/tasks/tasks.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task templates and repeating tasks (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let projectId: string;
  let taskId: string;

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

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    other = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant);
    otherToken = await login(other);
    projectId = (
      await http('post', '/projects')
        .send({ name: 'Source', code: 'SRC' })
        .expect(201)
    ).body.id;
    taskId = (
      await http('post', '')
        .send({ projectId, title: 'Payroll run', priority: 'high' })
        .expect(201)
    ).body.id;
    await http('post', `/${taskId}/checklist`)
      .send({ title: 'Check totals' })
      .expect(201);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('makes a task from a saved task', async () => {
    const template = await http('post', `/${taskId}/template`)
      .send({ name: 'Monthly pay' })
      .expect(201);
    const made = await http('post', `/templates/${template.body.id}/task`)
      .send({ projectId })
      .expect(201);
    expect(made.body).toMatchObject({ title: 'Payroll run', priority: 'high' });
    const detail = await http('get', `/${made.body.id}`).expect(200);
    expect(detail.body.checklist).toMatchObject([{ title: 'Check totals' }]);
    await http('post', `/templates/${template.body.id}/task`, otherToken)
      .send({ projectId })
      .expect(404);
  });

  it('makes a project with the saved workflow', async () => {
    await http('post', '/statuses')
      .send({ projectId, name: 'QA', category: 'in_progress' })
      .expect(201);
    const template = await http('post', `/projects/${projectId}/template`)
      .send({ name: 'With QA' })
      .expect(201);
    const project = await http('post', `/templates/${template.body.id}/project`)
      .send({ name: 'Copy', code: 'CPY' })
      .expect(201);
    const statuses = await http(
      'get',
      `/statuses?projectId=${project.body.id}`,
    ).expect(200);
    expect(statuses.body.map((s: { name: string }) => s.name)).toContain('QA');
    expect((await http('get', '/templates', otherToken)).body).toEqual([]);
  });

  it('creates each due copy once', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const schedule = await http('post', `/${taskId}/recurrence`)
      .send({ frequency: 'weekly', every: 1, startOn: today, dueInDays: 2 })
      .expect(201);
    await http('post', `/${taskId}/recurrence`)
      .send({ frequency: 'weekly', every: 1, startOn: '2020-01-01' })
      .expect(400);
    const context = {
      id: tenant.tenantId,
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: '',
    } as unknown as TenantContext;
    const processor = new TaskRecurrenceProcessor(
      { getActiveTenants: () => Promise.resolve([context]) } as never,
      { isEnabled: () => Promise.resolve(true) } as never,
      app.get(TenantDbService),
      app.get(TasksService),
      app.get(TaskExportSchedulesService),
      app.get(TenantClock),
      app.get(CORE_DB),
    );
    expect(await processor.process()).toEqual({ created: 1 });
    expect(await processor.process()).toEqual({ created: 0 });
    const [row] = await app
      .get(TenantDbService)
      .withTenantDb(context, (db) => db.select().from(taskRecurrence));
    expect(row.nextOn > today).toBe(true);
    expect(row.lastError).toBeNull();
    await http('delete', `/recurrences/${schedule.body.id}`, otherToken).expect(
      404,
    );
  });
});
