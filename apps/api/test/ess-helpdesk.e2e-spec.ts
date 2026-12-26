import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const PASSWORD = 'MemberPass123!';

describe('Employee self-service: helpdesk (e2e)', () => {
  let app: INestApplication;
  let tenant: TestTenant;
  let owner: string;
  let admin: string;
  let officer: string;
  let ravi: string;
  let other: string;
  let grievance: string;
  let ask: string;
  const call = (
    token: string,
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ) => {
    const r = request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`);
    return body ? r.send(body) : r;
  };
  const login = async (email: string, password: string) =>
    (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const user = async (name: string, role: string) => {
    const email = `${name}-${tenant.slug}@e2e.test`;
    await call(owner, 'post', '/auth/users', {
      email,
      password: PASSWORD,
      role,
    }).expect(201);
    return login(email, PASSWORD);
  };
  const employee = async (name: string) => {
    const token = await user(name, 'member');
    const id = (
      await call(owner, 'post', '/employees', {
        name,
        phone: '+15550001111',
        email: `${name}-${tenant.slug}@e2e.test`,
      }).expect(201)
    ).body.id as string;
    const { userId } = (await call(token, 'get', '/auth/me').expect(200)).body;
    await call(owner, 'put', `/people/profiles/${id}/user-link`, {
      userId,
    }).expect(200);
    return token;
  };
  const raise = async (kind: string) =>
    (
      await call(ravi, 'post', '/helpdesk/me/tickets', {
        kind,
        category: 'other',
        subject: `A ${kind}`,
        body: 'Details',
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['employees', 'people', 'helpdesk', 'onboarding'],
    });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    admin = await user('admin', 'admin');
    const role = (
      await call(owner, 'post', '/tenants/roles', {
        key: 'grievance-officer',
        name: 'Grievance officer',
        permissions: ['helpdesk:grievances:read', 'helpdesk:grievances:update'],
      }).expect(201)
    ).body as { key: string };
    officer = await user('officer', 'member');
    const { userId } = (await call(officer, 'get', '/auth/me').expect(200))
      .body;
    await call(owner, 'patch', `/tenants/members/${userId}/role`, {
      roleKey: role.key,
    }).expect(200);
    officer = await login(`officer-${tenant.slug}@e2e.test`, PASSWORD);
    ravi = await employee('ravi');
    other = await employee('other');
    ask = await raise('request');
    grievance = await raise('grievance');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps grievances from administrators', async () => {
    const queue = (await call(admin, 'get', '/helpdesk/tickets').expect(200))
      .body;
    expect(queue.rows.map((r: { id: string }) => r.id)).toEqual([ask]);
    const path = `/helpdesk/grievances/${grievance}`;
    await call(admin, 'get', '/helpdesk/grievances').expect(403);
    await call(admin, 'get', path).expect(403);
    await call(admin, 'post', `${path}/replies`, { body: 'x' }).expect(403);
    await call(admin, 'patch', path, { mine: true }).expect(403);
    await call(admin, 'get', `/helpdesk/tickets/${grievance}`).expect(404);
    await call(admin, 'patch', `/helpdesk/tickets/${grievance}`, {
      status: 'closed',
    }).expect(404);
    expect(
      (await call(officer, 'get', '/helpdesk/grievances').expect(200)).body
        .total,
    ).toBe(1);
    await call(officer, 'patch', path, { mine: true }).expect(200);
    await call(officer, 'get', '/helpdesk/tickets').expect(403);
    await call(ravi, 'get', '/helpdesk/tickets').expect(403);
  });

  it('lets no administrator mint a key that reads grievances', async () => {
    await call(admin, 'post', '/api-keys', {
      name: 'peek',
      permissions: ['helpdesk:grievances:read'],
    }).expect(400);
  });

  it('shows an employee their own tickets, without internal notes', async () => {
    const staff = `/helpdesk/tickets/${ask}`;
    await call(admin, 'post', `${staff}/replies`, {
      body: 'Private',
      internal: true,
    }).expect(201);
    await call(admin, 'post', `${staff}/replies`, { body: 'Hello' }).expect(
      201,
    );
    await call(admin, 'patch', staff, { status: 'resolved' }).expect(200);
    const mine = `/helpdesk/me/tickets/${ask}`;
    const seen = (await call(ravi, 'get', mine).expect(200)).body;
    expect(seen.replies.map((r: { body: string }) => r.body)).toEqual([
      'Hello',
    ]);
    const answered = await call(ravi, 'post', `${mine}/replies`, {
      body: 'Still wrong',
    }).expect(201);
    expect(answered.body.status).toBe('open');
    expect(JSON.stringify(answered.body)).not.toContain('Private');
    await call(other, 'get', mine).expect(404);
    await call(other, 'post', `${mine}/replies`, { body: 'x' }).expect(404);
    await call(admin, 'patch', staff, { status: 'closed' }).expect(200);
    await call(ravi, 'post', `${mine}/replies`, { body: 'x' }).expect(409);
    await call(admin, 'patch', staff, { status: 'open' }).expect(409);
  });

  it('shows published announcements in date and branch', async () => {
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const add = (title: string, extra: object) =>
      call(admin, 'post', '/helpdesk/announcements', {
        title,
        body: 'Text',
        publishOn: day(-2),
        ...extra,
      });
    await add('Now', {}).expect(201);
    await add('Later', { publishOn: day(3) }).expect(201);
    await add('Over', { expireOn: day(-1) }).expect(201);
    await add('Elsewhere', {
      branchId: '11111111-1111-4111-8111-111111111111',
    }).expect(201);
    await add('Backwards', { expireOn: day(-5) }).expect(400);
    const seen = (
      await call(ravi, 'get', '/helpdesk/me/announcements').expect(200)
    ).body;
    expect(seen.rows.map((r: { title: string }) => r.title)).toEqual(['Now']);
    expect(seen.total).toBe(1);
    await call(ravi, 'get', '/helpdesk/announcements').expect(403);
    await call(ravi, 'post', '/helpdesk/announcements', {}).expect(403);
  });

  // Policies need no onboarding journey: any linked employee can open them.
  it('lets an employee without a journey read company policies', async () => {
    await call(ravi, 'get', '/onboarding/me/policies').expect(200);
  });

  it('sets a due time by priority and reports requests without grievances', async () => {
    await call(admin, 'put', '/helpdesk/sla', {
      targets: [
        { priority: 'normal', hours: 48 },
        { priority: 'urgent', hours: 4 },
      ],
    }).expect(200);
    await call(admin, 'put', '/helpdesk/sla', {
      targets: [{ priority: 'urgent', hours: 0 }],
    }).expect(400);
    const raised = (
      await call(ravi, 'post', '/helpdesk/me/tickets', {
        kind: 'request',
        category: 'it',
        subject: 'Laptop',
        body: 'It will not start',
      }).expect(201)
    ).body as { id: string; createdAt: string; dueAt: string };
    const hours = (due: string) =>
      Math.round((Date.parse(due) - Date.parse(raised.createdAt)) / 3_600_000);
    expect(hours(raised.dueAt)).toBe(48);
    const urgent = (
      await call(admin, 'patch', `/helpdesk/tickets/${raised.id}`, {
        priority: 'urgent',
      }).expect(200)
    ).body;
    expect(hours(urgent.dueAt)).toBe(4);
    expect(urgent.overdue).toBe(false);
    await call(admin, 'patch', `/helpdesk/tickets/${raised.id}`, {
      status: 'resolved',
    }).expect(200);
    const report = (await call(admin, 'get', '/helpdesk/report').expect(200))
      .body;
    const all = (
      await call(admin, 'get', '/helpdesk/tickets?limit=100').expect(200)
    ).body.total as number;
    expect(
      report.byStatus.reduce(
        (sum: number, r: { count: number }) => sum + r.count,
        0,
      ),
    ).toBe(all);
    expect(report.averageResolveHours).not.toBeNull();
    await call(ravi, 'get', '/helpdesk/report').expect(403);
  });
});
