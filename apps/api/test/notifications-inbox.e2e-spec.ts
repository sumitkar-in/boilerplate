import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import {
  DigestService,
  NotificationsService,
} from '../src/modules/notifications';
import type { App } from 'supertest/types';
import { drainEvents } from './utils/drain-events';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Who = 'owner' | 'ana' | 'ben';
type Method = 'get' | 'post' | 'put' | 'patch';

describe('Notification inbox (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  const token = {} as Record<Who, string>;
  const email = {} as Record<Who, string>;
  const employee = {} as Record<Who, string>;
  let projectId = '';

  const server = () => request(app.getHttpServer());
  const http = (who: Who, method: Method, path: string) =>
    server()
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token[who]}`);
  const login = async (address: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: address, password })
        .expect(201)
    ).body.accessToken as string;

  const inbox = async (who: Who) =>
    (await http(who, 'get', '/notifications/inbox').expect(200)).body
      .rows as Array<{ id: string; type: string; title: string }>;
  const mailed = async (who: Who, title: string) =>
    (
      await http('owner', 'get', '/notifications?limit=100').expect(200)
    ).body.rows.filter(
      (row: { recipient: string; subject: string }) =>
        row.recipient === email[who] && row.subject.includes(title),
    ).length as number;

  const addTask = async (title: string, body: object = {}) => {
    const task = (
      await http('owner', 'post', '/tasks')
        .send({
          projectId,
          title,
          assigneeIds: [employee.ana, employee.owner],
          ...body,
        })
        .expect(201)
    ).body as { id: string };
    await drainEvents(app, tenant);
    return task.id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['tasks', 'notifications', 'employees'],
    });
    email.owner = tenant.ownerEmail.toLowerCase();
    token.owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const who of ['ana', 'ben'] as const) {
      email[who] = `${who}-${tenant.slug}@e2e.test`;
      const invite = await http('owner', 'post', '/auth/invites')
        .send({ email: email[who], role: who === 'ben' ? 'viewer' : 'member' })
        .expect(201);
      await server()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({
          token: invite.body.inviteToken,
          password: 'MemberPass1!',
          fullName: who,
        })
        .expect(201);
      token[who] = await login(email[who], 'MemberPass1!');
    }
    for (const who of ['owner', 'ana', 'ben'] as const)
      employee[who] = (
        await http('owner', 'post', '/employees')
          .send({ name: who, phone: '+15551234567', email: email[who] })
          .expect(201)
      ).body.id;
    projectId = (
      await http('owner', 'post', '/tasks/projects')
        .send({ name: 'Open', code: 'OPN' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('tells each person once, never the one who acted', async () => {
    await addTask('First');
    const rows = await inbox('ana');
    expect(rows).toHaveLength(1);
    expect(rows[0].type).toBe('tasks.task.created');
    expect(await inbox('owner')).toHaveLength(0);
    expect(await mailed('ana', 'First')).toBe(1);
    // The relay running again changes nothing.
    await drainEvents(app, tenant);
    expect(await inbox('ana')).toHaveLength(1);
  });

  it("lets a viewer clear their own and nobody reach another's", async () => {
    await addTask('For Ben', { assigneeIds: [employee.ben] });
    const [own] = await inbox('ben');
    const unread = async () =>
      (await http('ben', 'get', '/notifications/inbox/unread').expect(200))
        .body;
    expect(await unread()).toMatchObject({ unread: 1, pollSeconds: 60 });
    await http('ana', 'post', `/notifications/inbox/${own.id}/read`).expect(
      404,
    );
    await http('ben', 'post', `/notifications/inbox/${own.id}/read`).expect(
      204,
    );
    expect((await unread()).unread).toBe(0);
  });

  it('keeps each channel as the person chose it', async () => {
    const type = 'tasks.task.created';
    await http('ana', 'put', '/notifications/preferences')
      .send({ type, channel: 'email', enabled: false })
      .expect(200);
    await addTask('Quiet mail');
    expect((await inbox('ana'))[0].title).toContain('Quiet mail');
    expect(await mailed('ana', 'Quiet mail')).toBe(0);

    await http('ana', 'put', '/notifications/preferences')
      .send({ type, channel: 'email', enabled: true })
      .expect(200);
    await http('ana', 'put', '/notifications/preferences')
      .send({ type, channel: 'in_app', enabled: false })
      .expect(200);
    await addTask('Mail only');
    expect((await inbox('ana'))[0].title).not.toContain('Mail only');
    expect(await mailed('ana', 'Mail only')).toBe(1);
    // Ben's choices are untouched by Ana's.
    const bens = (
      await http('ben', 'get', '/notifications/preferences').expect(200)
    ).body as Array<{ enabled: boolean }>;
    expect(bens.every((p) => p.enabled)).toBe(true);
    await http('ben', 'put', '/notifications/preferences')
      .send({ type: 'other', channel: 'email', enabled: false })
      .expect(400);
  });

  it('tells about a task whose title fills its limit', async () => {
    const title = 'L'.repeat(255);
    await addTask(title, { assigneeIds: [employee.ben] });
    expect((await inbox('ben'))[0].title).toContain('LLLL');
  });

  it('says nothing about a task the person cannot open', async () => {
    const restricted = await addTask('Visible at first', {
      assigneeIds: [employee.ben],
    });
    const before = (await inbox('ben')).length;
    await http('owner', 'put', `/tasks/${restricted}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);
    await http('owner', 'post', `/tasks/${restricted}/comments`)
      .send({ body: 'secret', mentionIds: [employee.ben] })
      .expect(201);
    await drainEvents(app, tenant);
    expect(await inbox('ben')).toHaveLength(before);
    expect(await mailed('ben', 'You were mentioned')).toBe(0);
  });

  it('calls it a mention when the person is also an assignee', async () => {
    const id = await addTask('Talk', { assigneeIds: [employee.ben] });
    await http('owner', 'post', `/tasks/${id}/comments`)
      .send({ body: 'look', mentionIds: [employee.ben] })
      .expect(201);
    await drainEvents(app, tenant);
    const about = (await inbox('ben')).filter((r) => r.title.includes('Talk'));
    expect(about.map((r) => r.type).sort()).toEqual([
      'tasks.mentioned',
      'tasks.task.created',
    ]);
  });
});

describe('Digests (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['tasks', 'notifications', 'employees'],
    });
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('is off until asked for, sends once, and leaves out what was closed', async () => {
    const server = () => request(app.getHttpServer());
    const login = async (address: string, password: string) =>
      (
        await server()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', tenant.slug)
          .send({ email: address, password })
          .expect(201)
      ).body.accessToken as string;
    const owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const as = (token: string, method: Method, path: string) =>
      server()
        [method](`/api/v1${path}`)
        .set('Authorization', `Bearer ${token}`);
    const address = `dee-${tenant.slug}@e2e.test`;
    const invite = await as(owner, 'post', '/auth/invites')
      .send({ email: address, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', tenant.slug)
      .send({
        token: invite.body.inviteToken,
        password: 'MemberPass1!',
        fullName: 'Dee',
      })
      .expect(201);
    const dee = await login(address, 'MemberPass1!');
    const employee = (
      await as(owner, 'post', '/employees')
        .send({ name: 'Dee', phone: '+15551234567', email: address })
        .expect(201)
    ).body.id;
    const project = (
      await as(owner, 'post', '/tasks/projects')
        .send({ name: 'Open', code: 'OPN' })
        .expect(201)
    ).body.id;
    const ids: string[] = [];
    const quiet = async (enabled: boolean) =>
      as(dee, 'put', '/notifications/preferences')
        .send({ type: 'tasks.task.created', channel: 'in_app', enabled })
        .expect(200);
    await quiet(false);
    await as(owner, 'post', '/tasks')
      .send({
        projectId: project,
        title: 'Switched off',
        assigneeIds: [employee],
      })
      .expect(201);
    await drainEvents(app, tenant);
    await quiet(true);
    for (const title of ['Keep me', 'Hide me'])
      ids.push(
        (
          await as(owner, 'post', '/tasks')
            .send({ projectId: project, title, assigneeIds: [employee] })
            .expect(201)
        ).body.id,
      );
    await drainEvents(app, tenant);
    await as(owner, 'put', `/tasks/${ids[1]}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);

    const digests = app.get(DigestService, { strict: false });
    const context = {
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
    } as TenantContext;
    const noon = new Date();
    noon.setUTCHours(12, 0, 0, 0);
    expect(await digests.run(context, noon)).toBe(0);

    await as(dee, 'put', '/notifications/digest')
      .send({ frequency: 'daily' })
      .expect(200);
    const send = jest
      .spyOn(app.get(NotificationsService, { strict: false }), 'sendEmail')
      .mockResolvedValue('');
    // Before the hour nothing goes.
    const early = new Date(noon);
    early.setUTCHours(3);
    expect(await digests.run(context, early)).toBe(0);
    expect(await digests.run(context, noon)).toBe(1);
    expect(await digests.run(context, noon)).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
    const body = send.mock.calls[0][3];
    expect(body).toContain('Keep me');
    expect(body).not.toContain('Hide me');
    expect(body).not.toContain('Switched off');
    send.mockRestore();
  });
});
