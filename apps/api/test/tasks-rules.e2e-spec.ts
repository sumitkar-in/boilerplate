import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { TaskRuleEngine } from '../src/modules/tasks/task-rule-engine.service';
import { drainEvents } from './utils/drain-events';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Who = 'owner' | 'lead' | 'dev';
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

describe('Task rules (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  const token = {} as Record<Who, string>;
  const userId = {} as Record<Who, string>;
  const employee = {} as Record<Who, string>;
  let projectId = '';

  const server = () => request(app.getHttpServer());
  const http = (who: Who, method: Method, path: string) =>
    server()
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token[who]}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  const settle = async () => {
    // Each drain delivers what the last one's rules published.
    for (let i = 0; i < 5; i++) await drainEvents(app, tenant);
  };
  const add = async (title: string, body: object = {}) => {
    const id = (
      await http('owner', 'post', '/tasks')
        .send({ projectId, title, ...body })
        .expect(201)
    ).body.id as string;
    await settle();
    return id;
  };
  const read = async (id: string) =>
    (await http('owner', 'get', `/tasks/${id}`).expect(200)).body as {
      status: string;
      priority: string;
      labels: string[];
      assigneeIds: string[];
    };
  const rule = async (body: object, who: Who = 'owner') =>
    (
      await http(who, 'post', `/tasks/projects/${projectId}/rules`)
        .send({ name: 'r', ...body })
        .expect(201)
    ).body.id as string;
  const runs = async (id: string) =>
    (await http('owner', 'get', `/tasks/rules/${id}/runs`).expect(200))
      .body as Array<{ outcome: string }>;
  const clear = async () => {
    const all = (
      await http('owner', 'get', `/tasks/projects/${projectId}/rules`).expect(
        200,
      )
    ).body as Array<{ id: string }>;
    for (const { id } of all)
      await http('owner', 'delete', `/tasks/rules/${id}`).expect(200);
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['tasks', 'employees', 'notifications'],
    });
    token.owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const who of ['lead', 'dev'] as const) {
      const email = `${who}-${tenant.slug}@e2e.test`;
      const invite = await http('owner', 'post', '/auth/invites')
        .send({ email, role: 'member' })
        .expect(201);
      userId[who] = invite.body.userId;
      await server()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({
          token: invite.body.inviteToken,
          password: 'MemberPass1!',
          fullName: who,
        })
        .expect(201);
      token[who] = await login(email, 'MemberPass1!');
      employee[who] = (
        await http('owner', 'post', '/employees')
          .send({ name: who, phone: '+15551234567', email })
          .expect(201)
      ).body.id;
    }
    projectId = (
      await http('owner', 'post', '/tasks/projects')
        .send({ name: 'Auto', code: 'AU', visibility: 'private' })
        .expect(201)
    ).body.id;
    for (const [who, role] of [
      ['lead', 'manager'],
      ['dev', 'member'],
    ] as const)
      await http('owner', 'put', `/tasks/projects/${projectId}/members`)
        .send({ userId: userId[who], role })
        .expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  afterEach(clear);

  it('acts on a new task that meets its conditions, once', async () => {
    const id = await rule({
      trigger: 'created',
      conditions: { type: 'bug' },
      actions: [
        { type: 'set_priority', priority: 'high' },
        { type: 'add_label', label: 'triage' },
      ],
    });
    const bug = await add('Broken', { type: 'bug' });
    expect(await read(bug)).toMatchObject({
      priority: 'high',
      labels: ['triage'],
    });
    expect((await read(await add('Plain'))).labels).toEqual([]);
    await settle();
    expect(await runs(id)).toHaveLength(1);
  });

  it('shares work out in turn among those who can do it', async () => {
    await rule({
      trigger: 'created',
      actions: [{ type: 'assign', strategy: 'round_robin' }],
    });
    const got = [];
    for (const title of ['one', 'two', 'three'])
      got.push((await read(await add(title))).assigneeIds[0]);
    expect(new Set(got.slice(0, 2)).size).toBe(2);
    expect(got[2]).toBe(got[0]);
    expect([employee.lead, employee.dev]).toEqual(
      expect.arrayContaining(got.slice(0, 2)),
    );
  });

  it('stops two rules that set each other off', async () => {
    const forth = await rule({
      trigger: 'status_changed',
      triggerStatus: 'in_progress',
      actions: [{ type: 'set_status', status: 'todo' }],
    });
    const back = await rule({
      trigger: 'status_changed',
      triggerStatus: 'todo',
      actions: [{ type: 'set_status', status: 'in_progress' }],
    });
    const id = await add('Ping');
    await http('owner', 'patch', `/tasks/${id}`)
      .send({ status: 'in_progress' })
      .expect(200);
    await settle();
    expect((await read(id)).status).toBe('in_progress');
    expect(await runs(forth)).toHaveLength(1);
    expect(await runs(back)).toHaveLength(1);
  });

  it('records a refusal and still runs the others', async () => {
    const statuses = (
      await http(
        'owner',
        'get',
        `/tasks/statuses?projectId=${projectId}`,
      ).expect(200)
    ).body as Array<{ id: string; key: string }>;
    const done = statuses.find((s) => s.key === 'done')!;
    await http('owner', 'patch', `/tasks/statuses/${done.id}`)
      .send({ requirements: ['assignee'] })
      .expect(200);
    const refused = await rule({
      trigger: 'created',
      actions: [{ type: 'set_status', status: 'done' }],
    });
    await rule({
      trigger: 'created',
      actions: [{ type: 'add_label', label: 'seen' }],
    });
    const id = await add('Unowned');
    expect(await read(id)).toMatchObject({ status: 'todo', labels: ['seen'] });
    expect((await runs(refused))[0].outcome).toBe('refused');
    await http('owner', 'patch', `/tasks/statuses/${done.id}`)
      .send({ requirements: [] })
      .expect(200);
  });

  it('does nothing once its owner can no longer manage the project', async () => {
    const id = await rule(
      {
        trigger: 'created',
        actions: [{ type: 'add_label', label: 'mine' }],
      },
      'lead',
    );
    await http('owner', 'put', `/tasks/projects/${projectId}/members`)
      .send({ userId: userId.lead, role: 'member' })
      .expect(200);
    await http('lead', 'get', `/tasks/projects/${projectId}/rules`).expect(403);
    expect((await read(await add('After'))).labels).toEqual([]);
    expect((await runs(id))[0].outcome).toBe('refused');
    await http('owner', 'put', `/tasks/projects/${projectId}/members`)
      .send({ userId: userId.lead, role: 'manager' })
      .expect(200);
  });

  it('escalates an overdue task once, and tells the managers', async () => {
    const id = await rule({
      trigger: 'overdue',
      actions: [
        { type: 'set_priority', priority: 'urgent' },
        { type: 'notify', to: 'managers' },
      ],
    });
    const late = await add('Late', { dueDate: '2020-01-01' });
    const context = {
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
    } as TenantContext;
    const sweep = () =>
      app
        .get(TenantDbService, { strict: false })
        .withTenantDb(context, (db) =>
          db.transaction((tx) =>
            app
              .get(TaskRuleEngine, { strict: false })
              .sweep(tx, {
                id: tenant.tenantId,
                schemaName: tenant.schemaName,
              }),
          ),
        );
    await sweep();
    await sweep();
    expect((await read(late)).priority).toBe('urgent');
    expect(await runs(id)).toHaveLength(1);
    const inbox = (
      await http('lead', 'get', '/notifications/inbox').expect(200)
    ).body.rows as Array<{ type: string }>;
    expect(inbox.filter((n) => n.type === 'tasks.rule')).toHaveLength(1);
  });
});
