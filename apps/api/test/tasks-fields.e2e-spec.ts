import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { TaskReminderProcessor } from '../src/modules/tasks/cron/task-reminder.processor';
import { TASK_PERSONAL_REMINDER_JOB } from '../src/modules/tasks/cron/task-reminder.types';
import { taskReminder } from '../src/modules/tasks/entities/task-reminder';
import { TaskNotificationsHandler } from '../src/modules/tasks/events/task-notifications.handler';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task dates, reporter, requests and reminders (e2e)', () => {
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
    tenant = await provisionTestTenant({
      features: ['tasks', 'employees', 'notifications'],
    });
    other = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant);
    otherToken = await login(other);
    projectId = (
      await http('post', '/projects')
        .send({ name: 'Plan', code: 'PLN' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('takes a request with a start date and refuses one that starts after it is due', async () => {
    const made = await http('post', '')
      .send({
        projectId,
        title: 'Laptop',
        type: 'request',
        startDate: '2026-12-01',
        dueDate: '2026-12-10',
      })
      .expect(201);
    taskId = made.body.id;
    expect(made.body.startDate).toContain('2026-12-01');
    await http('patch', `/${taskId}`)
      .send({ startDate: '2026-12-11' })
      .expect(400);
    await http('patch', `/${taskId}`)
      .send({ dueDate: '2026-11-01' })
      .expect(400);
    await http('post', '')
      .send({
        projectId,
        title: 'Bad',
        startDate: '2026-12-11',
        dueDate: '2026-12-10',
      })
      .expect(400);
  });

  it('keeps a reporter that can be set and cleared', async () => {
    const who = '11111111-1111-4111-8111-111111111111';
    const set = await http('patch', `/${taskId}`)
      .send({ reporterId: who })
      .expect(200);
    expect(set.body.reporterId).toBe(who);
    const cleared = await http('patch', `/${taskId}`)
      .send({ reporterId: null })
      .expect(200);
    expect(cleared.body.reporterId).toBeNull();
  });

  it('reports a new task under the creator’s own employee record', async () => {
    const me = await server()
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Owner', phone: '9999999999', email: tenant.ownerEmail })
      .expect(201);
    const made = await http('post', '')
      .send({ projectId, title: 'Mine' })
      .expect(201);
    expect(made.body.reporterId).toBe(me.body.id);
  });

  it('mails a due reminder once, to the person who set it', async () => {
    const context = {
      id: tenant.tenantId,
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: '',
    } as unknown as TenantContext;
    const tenantDb = app.get(TenantDbService);
    const added = await http('post', `/${taskId}/reminders`)
      .send({ remindAt: '2099-01-01T09:00:00Z' })
      .expect(201);
    await tenantDb.withTenantDb(context, (db) =>
      db
        .update(taskReminder)
        .set({ remindAt: new Date(Date.now() - 1000) })
        .where(eq(taskReminder.id, added.body.id)),
    );
    const published: Array<{ type: string; payload: unknown }> = [];
    const processor = new TaskReminderProcessor(
      { getActiveTenants: () => Promise.resolve([context]) } as never,
      { isEnabled: () => Promise.resolve(true) } as never,
      tenantDb,
      {
        publish: (_tx: unknown, e: { type: string; payload: unknown }) => {
          published.push(e);
          return Promise.resolve();
        },
      } as never,
      app.get(ConfigService),
      {} as never,
    );
    const sweep = () =>
      processor.process({ name: TASK_PERSONAL_REMINDER_JOB } as never);
    expect(await sweep()).toEqual({ reminded: 1 });
    expect(await sweep()).toEqual({ reminded: 0 });

    const send = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockResolvedValue(undefined);
    await tenantDb.withTenantDb(context, (tx) =>
      app
        .get(TaskNotificationsHandler)
        .handle({ ...published[0], id: randomUUID(), actorId: null } as never, {
          tenant: context,
          tx,
        }),
    );
    expect(send.mock.calls.map((c) => c[1])).toEqual([
      tenant.ownerEmail.toLowerCase(),
    ]);
    send.mockRestore();
  });

  it('holds a person’s own reminders, in the future only', async () => {
    await http('post', `/${taskId}/reminders`)
      .send({ remindAt: '2020-01-01T09:00:00Z' })
      .expect(400);
    const added = await http('post', `/${taskId}/reminders`)
      .send({ remindAt: '2099-01-01T09:00:00Z' })
      .expect(201);
    expect(
      (await http('get', `/${taskId}/reminders`).expect(200)).body,
    ).toHaveLength(1);
    await http('get', `/${taskId}/reminders`, otherToken).expect(404);
    await http(
      'delete',
      `/${taskId}/reminders/${added.body.id}`,
      otherToken,
    ).expect(404);
    await http('delete', `/${taskId}/reminders/${added.body.id}`).expect(200);
  });
});
