import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { drainEvents } from './utils/drain-events';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Who = 'owner' | 'boss' | 'dev';
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

describe('Task timers and timesheets (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  const token = {} as Record<Who, string>;
  const employee = {} as Record<Who, string>;
  const userId = {} as Record<Who, string>;
  let secret = '';
  let open = '';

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
  const log = (task: string, spentOn: string, body: object = {}) =>
    http('dev', 'post', `/tasks/${task}/time-logs`).send({
      minutes: 60,
      spentOn,
      ...body,
    });
  type Week = {
    weekStart: string;
    sheet: null | { state: string; approvalRequestId: string };
    entries: Array<{ title?: string; minutes: number; billable: boolean }>;
  };
  const week = async (day: string) =>
    (await http('dev', 'get', `/tasks/timesheets?week=${day}`).expect(200))
      .body as Week;
  const decide = async (decision: 'approve' | 'reject', id: string) => {
    await http('boss', 'post', `/approvals/requests/${id}/${decision}`)
      .send({})
      .expect(200);
    await drainEvents(app, tenant);
  };

  const notices = async (who: Who) =>
    (
      (await http(who, 'get', '/notifications/inbox').expect(200)).body
        .rows as Array<{ type: string; link: string }>
    )
      .filter((n) => n.link === '/tasks/timesheets')
      .map((n) => n.type);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['tasks', 'employees', 'people', 'notifications'],
    });
    token.owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const who of ['boss', 'dev'] as const) {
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
    for (const who of ['boss', 'dev'] as const)
      await http('owner', 'put', `/people/profiles/${employee[who]}/user-link`)
        .send({ userId: userId[who] })
        .expect(200);
    await http('owner', 'patch', `/employees/${employee.dev}`)
      .send({ managerId: employee.boss })
      .expect(200);
    const projectId = (
      await http('owner', 'post', '/tasks/projects')
        .send({ name: 'Time', code: 'TM' })
        .expect(201)
    ).body.id;
    const add = async (title: string) =>
      (
        await http('owner', 'post', '/tasks')
          .send({ projectId, title, assigneeIds: [employee.dev] })
          .expect(201)
      ).body.id as string;
    open = await add('Open work');
    secret = await add('Secret work');
    // Restricted to the owner and the one doing it: the manager above may not open it.
    await http('owner', 'put', `/tasks/${secret}/access`)
      .send({ restricted: true, userIds: [userId.dev] })
      .expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('runs one timer at a time and turns it into a log', async () => {
    await http('dev', 'post', `/tasks/${open}/timer`).send({}).expect(201);
    await http('dev', 'post', `/tasks/${secret}/timer`).send({}).expect(409);
    const running = await http('dev', 'get', '/tasks/timer').expect(200);
    expect(running.body.timer.taskId).toBe(open);
    const stopped = await http('dev', 'post', '/tasks/timer/stop')
      .send({ spentOn: '2026-03-02', billable: true })
      .expect(201);
    expect(stopped.body).toMatchObject({ minutes: 1, billable: true });
    expect(
      (await http('dev', 'get', '/tasks/timer').expect(200)).body.timer,
    ).toBeNull();
    await http('dev', 'post', '/tasks/timer/stop')
      .send({ spentOn: '2026-03-02' })
      .expect(404);
  });

  it('sends a week up the reporting line and locks it', async () => {
    await log(secret, '2026-03-08', { billable: false }).expect(201);
    await http('dev', 'post', '/tasks/timesheets')
      .send({ week: '2026-03-04' })
      .expect(201);
    const sent = await week('2026-03-02');
    expect(sent.weekStart).toBe('2026-03-02');
    expect(sent.sheet!.state).toBe('submitted');
    expect(sent.entries.map((e) => e.billable)).toEqual([true, false]);

    await log(open, '2026-03-03').expect(409);
    await log(open, '2026-03-09').expect(201);
    await http('dev', 'post', '/tasks/timesheets')
      .send({ week: '2026-03-02' })
      .expect(409);
    await http('dev', 'post', `/tasks/${open}/timer`).send({}).expect(201);
    await http('dev', 'post', '/tasks/timer/stop')
      .send({ spentOn: '2026-03-05' })
      .expect(409);
    // Refused, so it is still running.
    expect(
      (await http('dev', 'get', '/tasks/timer').expect(200)).body.timer,
    ).not.toBeNull();
    await http('dev', 'delete', '/tasks/timer').expect(200);
  });

  it('shows the approver only the titles they may see, and reopens on rejection', async () => {
    const waiting = (
      await http('boss', 'get', '/tasks/timesheets/to-approve').expect(200)
    ).body as Array<NonNullable<Week['sheet']> & Week>;
    expect(waiting).toHaveLength(1);
    expect(waiting[0].entries.map((e) => e.title)).toEqual([
      'Open work',
      undefined,
    ]);
    expect(
      (await http('dev', 'get', '/tasks/timesheets/to-approve').expect(200))
        .body,
    ).toEqual([]);
    expect(await notices('boss')).toContain('tasks.approval.requested');
    const id = waiting[0].approvalRequestId;
    await http('dev', 'post', `/approvals/requests/${id}/approve`)
      .send({})
      .expect(403);
    await decide('reject', id);
    expect((await week('2026-03-02')).sheet!.state).toBe('rejected');
    expect(await notices('dev')).toContain('tasks.approval.decided');
    await log(open, '2026-03-03').expect(201);
  });

  it('keeps an approved week as it was, even if a task goes', async () => {
    await http('dev', 'post', '/tasks/timesheets')
      .send({ week: '2026-03-02' })
      .expect(201);
    await decide(
      'approve',
      (await week('2026-03-02')).sheet!.approvalRequestId,
    );
    const approved = await week('2026-03-02');
    expect(approved.sheet!.state).toBe('approved');
    expect(approved.entries).toHaveLength(3);
    await log(open, '2026-03-02').expect(409);
    await http('owner', 'delete', `/tasks/${secret}`).expect(200);
    expect((await week('2026-03-02')).entries).toHaveLength(3);
  });

  it('goes to the owner when the reporting line reaches no login', async () => {
    await http('owner', 'put', `/people/profiles/${employee.boss}/user-link`)
      .send({ userId: null })
      .expect(200);
    await log(open, '2026-04-07').expect(201);
    await http('dev', 'post', '/tasks/timesheets')
      .send({ week: '2026-04-07' })
      .expect(201);
    const waiting = await http(
      'owner',
      'get',
      '/tasks/timesheets/to-approve',
    ).expect(200);
    expect(waiting.body).toHaveLength(1);
  });
});
