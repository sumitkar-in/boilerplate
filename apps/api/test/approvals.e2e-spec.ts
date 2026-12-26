import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ApproversService } from '../src/core/approvals/approvers.service';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { ApprovalRemindersService } from '../src/core/approvals/reminders.service';
import { drainEvents } from './utils/drain-events';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Person = { token: string; userId: string; employeeId: string };

describe('Approvals (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let report: Person;
  let manager: Person;
  let director: Person;
  let stranger: Person;
  let typeId: string;
  let month = 0;

  const login = async (email: string, password: string) =>
    (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const send = (
    token: string,
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  async function person(name: string, managerId?: string): Promise<Person> {
    const email = `${name}-${tenant.slug}@e2e.test`;
    const password = 'MemberPass123!';
    await send(owner, 'post', '/auth/users', {
      email,
      password,
      role: 'member',
    }).expect(201);
    const token = await login(email, password);
    const userId = (
      JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    const employee = await send(owner, 'post', '/employees', {
      name,
      phone: '+15550007000',
      email,
      managerId,
    }).expect(201);
    const employeeId = employee.body.id as string;
    await send(owner, 'put', `/people/profiles/${employeeId}/user-link`, {
      userId,
    }).expect(200);
    return { token, userId, employeeId };
  }

  /** The report asks for one Monday in a month of 2031 that no earlier test used. */
  async function askLeave() {
    month += 1;
    const first = new Date(Date.UTC(2031, month - 1, 1));
    first.setUTCDate(1 + ((8 - first.getUTCDay()) % 7));
    const day = first.toISOString().slice(0, 10);
    const leave = await send(report.token, 'post', '/leave/me/requests', {
      leaveTypeId: typeId,
      fromDate: day,
      toDate: day,
    }).expect(201);
    return leave.body.id as string;
  }
  const inbox = async (who: Person) =>
    (await send(who.token, 'get', '/approvals/inbox').expect(200)).body
      .rows as Array<{ id: string; subjectId: string; currentStep: number }>;
  const open = async (who: Person, leaveId: string) =>
    (await inbox(who)).find((r) => r.subjectId === leaveId);
  const statusOf = async (leaveId: string) =>
    (
      await send(report.token, 'get', '/leave/me/requests').expect(200)
    ).body.rows.find((r: { id: string }) => r.id === leaveId).status as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['employees', 'people', 'leave', 'departments'],
    });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    director = await person('director');
    manager = await person('manager', director.employeeId);
    report = await person('report', manager.employeeId);
    stranger = await person('stranger');
    const type = await send(owner, 'post', '/leave/types', {
      name: 'Casual',
      allowNegative: true,
    }).expect(201);
    typeId = type.body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('by default lets anyone above decide, and nobody else', async () => {
    const leaveId = await askLeave();
    const mine = await open(manager, leaveId);
    expect(mine).toBeDefined();
    expect(await open(director, leaveId)).toBeDefined();
    expect(await open(stranger, leaveId)).toBeUndefined();
    expect(await open(report, leaveId)).toBeUndefined();
    const path = `/approvals/requests/${mine!.id}`;
    await send(stranger.token, 'post', `${path}/approve`, {}).expect(403);
    await send(stranger.token, 'get', path).expect(403);
    await send(report.token, 'post', `${path}/approve`, {}).expect(403);
    const both = await Promise.all([
      send(manager.token, 'post', `${path}/approve`, {}),
      send(director.token, 'post', `${path}/approve`, {}),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    await drainEvents(app, tenant);
    expect(await statusOf(leaveId)).toBe('approved');
  });

  it('follows a tenant chain step by step and keeps it when the chain changes', async () => {
    const chain = (steps: object[]) =>
      send(owner, 'post', '/approvals/chains', {
        subject: 'leave.request',
        name: 'Two levels',
        steps,
      }).expect(201);
    const level = (n: number) => ({
      approver: { type: 'reporting_manager', level: n },
    });
    await send(manager.token, 'post', '/approvals/chains', {
      subject: 'leave.request',
      name: 'Mine',
      steps: [{ approver: { type: 'user', userId: manager.userId } }],
    }).expect(403);
    await chain([level(1), level(2)]);

    const leaveId = await askLeave();
    expect(await open(director, leaveId)).toBeUndefined();
    const first = await open(manager, leaveId);
    const path = `/approvals/requests/${first!.id}`;
    await send(director.token, 'post', `${path}/approve`, {}).expect(403);
    const changed = await chain([level(1)]);
    expect(changed.body.version).toBe(2);

    const moved = await send(
      manager.token,
      'post',
      `${path}/approve`,
      {},
    ).expect(200);
    expect(moved.body).toMatchObject({ status: 'pending', currentStep: 1 });
    await drainEvents(app, tenant);
    expect(await statusOf(leaveId)).toBe('pending');
    await send(manager.token, 'post', `${path}/approve`, {}).expect(403);
    await send(director.token, 'post', `${path}/reject`, {
      note: 'Busy week',
    }).expect(200);
    await drainEvents(app, tenant);
    expect(await statusOf(leaveId)).toBe('rejected');
    const history = await send(report.token, 'get', path).expect(200);
    expect(
      history.body.actions.map((a: { action: string }) => a.action),
    ).toEqual(['approve', 'reject']);
  });

  it('escalates a neglected request once', async () => {
    await send(owner, 'post', '/approvals/chains', {
      subject: 'leave.request',
      name: 'Two levels',
      steps: [
        {
          approver: { type: 'reporting_manager', level: 1 },
          remindAfterHours: 1,
          escalateAfterHours: 2,
          escalateTo: { type: 'user', userId: stranger.userId },
        },
      ],
    }).expect(201);
    const leaveId = await askLeave();
    const reminders = app.get(ApprovalRemindersService, { strict: false });
    const context = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      enabledFeatures: new Set(['people']),
    };
    const later = (hours: number) => new Date(Date.now() + hours * 3_600_000);
    expect(await open(stranger, leaveId)).toBeUndefined();
    expect(await reminders.sweep(context, later(1.5))).toBeGreaterThan(0);
    await reminders.sweep(context, later(3));
    expect(await reminders.sweep(context, later(4))).toBe(0);
    const pending = await open(stranger, leaveId);
    expect(pending).toBeDefined();
    await send(
      stranger.token,
      'post',
      `/approvals/requests/${pending!.id}/approve`,
      {},
    ).expect(200);
    await drainEvents(app, tenant);
    expect(await statusOf(leaveId)).toBe('approved');
  });

  it('follows a change of manager in the inbox', async () => {
    await send(owner, 'post', '/approvals/chains', {
      subject: 'leave.request',
      name: 'Two levels',
      steps: [{ approver: { type: 'reporting_manager', level: 1 } }],
    }).expect(201);
    const leaveId = await askLeave();
    expect(await open(manager, leaveId)).toBeDefined();
    const move = (managerId: string) =>
      send(owner, 'patch', `/employees/${report.employeeId}`, {
        managerId,
      }).expect(200);
    await move(stranger.employeeId);
    expect(await open(manager, leaveId)).toBeUndefined();
    expect(await open(stranger, leaveId)).toBeDefined();
    await move(manager.employeeId);
    await send(owner, 'delete', `/employees/${report.employeeId}`).expect(409);
  });

  it('credits comp-off once approved, and shows the team calendar', async () => {
    await send(owner, 'post', '/leave/types/seed-default').expect(201);
    const claim = (workedOn: string) =>
      send(report.token, 'post', '/leave/me/comp-offs', { workedOn });
    // 2026-12-07 was a Monday, 2026-12-06 a Sunday.
    await claim('2026-12-07').expect(400);
    const sunday = await claim('2026-12-06').expect(201);
    await claim('2026-12-06').expect(409);
    const pending = await open(manager, sunday.body.id);
    await send(
      manager.token,
      'post',
      `/approvals/requests/${pending!.id}/approve`,
      {},
    ).expect(200);
    await drainEvents(app, tenant);
    const balances = await send(
      report.token,
      'get',
      '/leave/me/balances?year=2026',
    ).expect(200);
    expect(
      balances.body.find((b: { name: string }) => b.name === 'Compensatory off')
        .balance,
    ).toBe(1000);

    const view = (who: Person) =>
      send(
        who.token,
        'get',
        '/leave/team/calendar?from=2031-01-01&to=2031-02-28',
      ).expect(200);
    const names = async (who: Person) =>
      (await view(who)).body.leave.map(
        (l: { employeeName: string }) => l.employeeName,
      );
    expect(await names(manager)).toContain('report');
    expect(await names(report)).toEqual([]);
    const report2026 = await send(
      owner,
      'get',
      '/leave/reports/balances?year=2026',
    ).expect(200);
    expect(report2026.body.rows[0]).toMatchObject({
      employeeName: 'report',
      granted: 1000,
      balance: 1000,
    });
    await send(
      manager.token,
      'get',
      '/leave/reports/balances?year=2026',
    ).expect(403);
  });

  it('lets a stand-in decide only while the delegation is in force', async () => {
    const delegate = (from: Person, to: Person, start: number, end: number) =>
      send(from.token, 'post', '/approvals/delegations', {
        toEmail: `${to === stranger ? 'stranger' : 'director'}-${tenant.slug}@e2e.test`,
        startsAt: new Date(Date.now() + start).toISOString(),
        endsAt: new Date(Date.now() + end).toISOString(),
      });
    const revoke = (from: Person, id: string) =>
      send(from.token, 'delete', `/approvals/delegations/${id}`);
    const HOUR = 3_600_000;
    const leaveId = await askLeave();
    const id = (await open(manager, leaveId))!.id;
    const approve = (who: Person) =>
      send(who.token, 'post', `/approvals/requests/${id}/approve`, {});

    await delegate(manager, stranger, HOUR, 2 * HOUR).expect(201);
    await approve(stranger).expect(403);
    await delegate(manager, stranger, 0, -HOUR).expect(400);
    const short = await delegate(manager, stranger, -HOUR, 1500).expect(201);
    expect(await open(stranger, leaveId)).toBeDefined();
    await new Promise((r) => setTimeout(r, 2000));
    expect(await open(stranger, leaveId)).toBeUndefined();
    await approve(stranger).expect(403);
    await revoke(stranger, short.body.id as string).expect(404);

    const live = await delegate(manager, stranger, -HOUR, HOUR).expect(201);
    // Handed on once only: the stand-in's own stand-in gets nothing.
    const onward = await delegate(stranger, director, -HOUR, HOUR).expect(201);
    await approve(director).expect(403);
    await revoke(manager, live.body.id as string).expect(200);
    await approve(stranger).expect(403);
    await revoke(stranger, onward.body.id as string).expect(200);

    await delegate(manager, stranger, -HOUR, HOUR).expect(201);
    expect(await open(stranger, leaveId)).toBeDefined();
    await approve(stranger).expect(200);
    const seen = await send(
      stranger.token,
      'get',
      `/approvals/requests/${id}`,
    ).expect(200);
    expect(seen.body.actions.at(-1)).toMatchObject({
      actorId: stranger.userId,
      onBehalfOf: manager.userId,
    });

    // A requester who is also the named approver cannot approve through a stand-in.
    await send(owner, 'post', '/approvals/chains', {
      subject: 'leave.request',
      name: 'Two levels',
      steps: [{ approver: { type: 'user', userId: report.userId } }],
    }).expect(201);
    await delegate(report, stranger, -HOUR, HOUR).expect(201);
    const own = await askLeave();
    const [request] = (
      await send(owner, 'get', '/approvals/inbox?limit=100').expect(200)
    ).body.rows.filter((r: { subjectId: string }) => r.subjectId === own);
    await send(
      stranger.token,
      'post',
      `/approvals/requests/${request.id}/approve`,
      {},
    ).expect(403);
    await send(owner, 'post', '/approvals/chains', {
      subject: 'leave.request',
      name: 'Two levels',
      steps: [{ approver: { type: 'reporting_manager', level: 1 } }],
    }).expect(201);
  });

  it('knows the department of whoever submits, when People is on', async () => {
    const department = await send(owner, 'post', '/departments', {
      name: 'Accounts',
    }).expect(201);
    await send(owner, 'patch', `/employees/${report.employeeId}`, {
      departmentId: department.body.id,
    }).expect(200);
    const context = (features: string[]) => {
      const who = {
        tenantId: tenant.tenantId,
        tenantSlug: tenant.slug,
        schemaName: tenant.schemaName,
        enabledFeatures: new Set(features),
      };
      return app
        .get(TenantDbService, { strict: false })
        .withTenantDb(who, (db) =>
          app
            .get(ApproversService, { strict: false })
            .context(db, who, report.userId, {}),
        );
    };
    expect(await context(['people'])).toEqual({
      departmentId: department.body.id,
    });
    expect(await context([])).toEqual({ departmentId: null });
  });

  it('drops the request when the leave is withdrawn', async () => {
    const leaveId = await askLeave();
    expect(await open(manager, leaveId)).toBeDefined();
    await send(
      report.token,
      'post',
      `/leave/requests/${leaveId}/cancel`,
    ).expect(200);
    expect(await open(manager, leaveId)).toBeUndefined();
  });
});
