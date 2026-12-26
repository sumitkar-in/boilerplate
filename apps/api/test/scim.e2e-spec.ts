import { TASK_EVENTS } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { TaskNotificationsHandler } from '../src/modules/tasks/events/task-notifications.handler';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

const TYPE = 'application/scim+json';

describe('SCIM provisioning (e2e)', () => {
  let app: INestApplication<App>;
  let a: TestTenant;
  let b: TestTenant;
  let ownerA = '';
  let ownerB = '';
  let scimA = '';
  let scimB = '';

  type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
  const server = () => request(app.getHttpServer());
  const http = (method: Method, url: string, token: string) =>
    server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const scim = (method: Method, url: string, token = scimA) =>
    http(method, `/scim/v2${url}`, token);
  const send = (method: Method, url: string, body: object, token = scimA) =>
    scim(method, url, token)
      .set('Content-Type', TYPE)
      .send(JSON.stringify(body));
  const active = (value: unknown) => ({
    Operations: [{ op: 'Replace', path: 'active', value }],
  });
  const login = (tenant: TestTenant, email: string, password: string) =>
    server()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email, password });
  const token = async (tenant: TestTenant) =>
    (await login(tenant, tenant.ownerEmail, tenant.ownerPassword).expect(201))
      .body.accessToken as string;
  const addMember = async (owner: string, email: string) =>
    (
      await http('post', '/auth/users', owner)
        .send({ email, password: 'MemberPass123!', role: 'member' })
        .expect(201)
    ).body.userId as string;

  beforeAll(async () => {
    app = await createTestApp();
    a = await provisionTestTenant({
      features: ['tasks', 'employees', 'notifications'],
    });
    b = await provisionTestTenant({ features: ['tasks'] });
    ownerA = await token(a);
    ownerB = await token(b);
    scimA = (await http('post', '/tenants/scim-token', ownerA).expect(201)).body
      .token;
    scimB = (await http('post', '/tenants/scim-token', ownerB).expect(201)).body
      .token;
  });

  afterAll(async () => {
    await teardownTestTenant(a);
    await teardownTestTenant(b);
    await app.close();
  });

  it('accepts only its own token, and its token nowhere else', async () => {
    await scim('get', '/Users', 'scim_wrong').expect(401);
    await scim('get', '/Users', ownerA).expect(401);
    await http('get', '/tasks/projects', scimA).expect(401);
    await http('get', '/tenants/scim-token', scimA).expect(401);
    const email = `plain-${a.slug}@e2e.test`;
    await addMember(ownerA, email);
    const member = (await login(a, email, 'MemberPass123!').expect(201)).body
      .accessToken as string;
    await http('post', '/tenants/scim-token', member).expect(403);
  });

  it('invites a new person, who has no access until they accept', async () => {
    const email = `new-${a.slug}@e2e.test`;
    const created = await send('post', '/Users', {
      userName: email.toUpperCase(),
      externalId: 'dir-1',
      displayName: 'New Person',
      roles: [{ value: 'owner' }],
    }).expect(201);
    expect(created.headers['content-type']).toContain(TYPE);
    expect(created.body).toMatchObject({ userName: email, active: true });
    await send('post', '/Users', { userName: email }).expect(409);
    const found = await scim(
      'get',
      `/Users?filter=${encodeURIComponent(`userName eq "${email}"`)}`,
    ).expect(200);
    expect(JSON.parse(found.text)).toMatchObject({ totalResults: 1 });
    await scim('get', '/Users?filter=title%20eq%20%22x%22').expect(400);
    await login(a, email, 'anything-at-all-1!').expect(401);
    const members = await http('get', '/tenants/members', ownerA).expect(200);
    expect(
      (members.body.rows as { email: string }[]).find((m) => m.email === email),
    ).toMatchObject({ role: 'member', status: 'invited' });
  });

  it('switches a shared account off in one company only', async () => {
    const email = `both-${a.slug}@e2e.test`;
    const id = await addMember(ownerA, email);
    await send('post', '/Users', { userName: email }, scimB).expect(201);
    const invite = await http('post', '/auth/invites', ownerB)
      .send({ email, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', b.slug)
      .send({ token: invite.body.inviteToken, password: 'MemberPass123!' })
      .expect(201);
    const inA = (await login(a, email, 'MemberPass123!').expect(201)).body;
    const inB = (await login(b, email, 'MemberPass123!').expect(201)).body;

    await send('patch', `/Users/${id}`, active('False')).expect(200);
    await http('get', '/tasks/projects', inA.accessToken).expect(401);
    await server()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: inA.refreshToken })
      .expect(401);
    await http('get', '/tasks/projects', inB.accessToken).expect(200);
    await login(b, email, 'MemberPass123!').expect(201);
    expect(
      JSON.parse((await scim('get', `/Users/${id}`).expect(200)).text),
    ).toMatchObject({ active: false });

    await send('patch', `/Users/${id}`, active(true)).expect(200);
    await login(a, email, 'MemberPass123!').expect(201);
    await server()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: inA.refreshToken })
      .expect(401);
    await send('put', `/Users/${id}`, { userName: 'other@e2e.test' }).expect(
      400,
    );
    await scim('delete', `/Users/${id}`).expect(204);
    await scim('get', `/Users/${id}`).expect(404);
  });

  it("cannot reach another company's people or groups", async () => {
    const id = await addMember(ownerB, `only-${b.slug}@e2e.test`);
    const group = JSON.parse(
      (
        await send('post', '/Groups', { displayName: 'B team' }, scimB).expect(
          201,
        )
      ).text,
    ) as { id: string };
    await scim('get', `/Users/${id}`).expect(404);
    await send('patch', `/Users/${id}`, active(false)).expect(404);
    await scim('delete', `/Users/${id}`).expect(404);
    await scim('get', `/Groups/${group.id}`).expect(404);
    await scim('delete', `/Groups/${group.id}`).expect(404);
    await send('post', '/Groups', {
      displayName: 'Borrowed',
      members: [{ value: id }],
    }).expect(400);
  });

  it('keeps its own groups, which are not edited by hand', async () => {
    const id = await addMember(ownerA, `grouped-${a.slug}@e2e.test`);
    const group = JSON.parse(
      (
        await send('post', '/Groups', {
          displayName: 'Engineering',
          externalId: 'g-1',
        }).expect(201)
      ).text,
    ) as { id: string };
    const patched = await send('patch', `/Groups/${group.id}`, {
      Operations: [{ op: 'add', path: 'members', value: [{ value: id }] }],
    }).expect(200);
    expect(JSON.parse(patched.text).members).toEqual([{ value: id }]);
    await http('put', `/groups/${group.id}/members`, ownerA)
      .send({ userIds: [] })
      .expect(409);
    await http('delete', `/groups/${group.id}`, ownerA).expect(409);
    const removed = await send('patch', `/Groups/${group.id}`, {
      Operations: [{ op: 'remove', path: `members[value eq "${id}"]` }],
    }).expect(200);
    expect(JSON.parse(removed.text).members).toEqual([]);
  });

  const promote = (userId: string, roleKey: string) =>
    http('patch', `/tenants/members/${userId}/role`, ownerA)
      .send({ roleKey })
      .expect(200);

  it('switches off an administrator, but never the last owner', async () => {
    const email = `admin-${a.slug}@e2e.test`;
    const id = await addMember(ownerA, email);
    await promote(id, 'admin');
    const session = (await login(a, email, 'MemberPass123!').expect(201)).body;
    await send('patch', `/Users/${id}`, active(false)).expect(200);
    await http('get', '/tasks/projects', session.accessToken).expect(401);

    await send('patch', `/Users/${id}`, active(true)).expect(200);
    await promote(id, 'owner');
    const members = await http('get', '/tenants/members', ownerA).expect(200);
    const first = (
      members.body.rows as { userId: string; email: string }[]
    ).find((m) => m.email === a.ownerEmail)!;
    const results = await Promise.all(
      [first.userId, id].map((u) =>
        send('patch', `/Users/${u}`, active(false)),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    // Whoever stayed signs the rest of the tests.
    if (results[0].status === 200) {
      await send('patch', `/Users/${first.userId}`, active(true)).expect(200);
      ownerA = await token(a);
    }
  });

  it('forgets a role once the person is removed by hand', async () => {
    const email = `back-${a.slug}@e2e.test`;
    const id = await addMember(ownerA, email);
    await send('patch', `/Users/${id}`, active(false)).expect(200);
    await send('patch', `/Users/${id}`, active(true)).expect(200);
    await http('delete', `/tenants/members/${id}`, ownerA).expect(200);
    await send('patch', `/Users/${id}`, active(true)).expect(200);
    await login(a, email, 'MemberPass123!').expect(401);
  });

  it('takes back the member list it gave, switched off people included', async () => {
    const id = await addMember(ownerA, `listed-${a.slug}@e2e.test`);
    const group = JSON.parse(
      (
        await send('post', '/Groups', {
          displayName: 'Night shift',
          members: [{ value: id }],
        }).expect(201)
      ).text,
    ) as { id: string; members: { value: string }[] };
    await send('patch', `/Users/${id}`, active(false)).expect(200);
    await send('put', `/Groups/${group.id}`, {
      displayName: 'Night shift',
      members: group.members,
    }).expect(200);
  });

  it('sends no task mail to someone switched off, employee record or not', async () => {
    const email = `leaver-${a.slug}@e2e.test`;
    const id = await addMember(ownerA, email);
    const employeeId = (
      await http('post', '/employees', ownerA)
        .send({ name: 'Leaver', phone: '9999999999', email })
        .expect(201)
    ).body.id as string;
    const projectId = (
      await http('post', '/tasks/projects', ownerA)
        .send({ name: 'Open', code: 'OPN' })
        .expect(201)
    ).body.id as string;
    const taskId = (
      await http('post', '/tasks', ownerA)
        .send({ projectId, title: 'Theirs', assigneeIds: [employeeId] })
        .expect(201)
    ).body.id as string;
    const context = {
      id: a.tenantId,
      tenantId: a.tenantId,
      tenantSlug: a.slug,
      schemaName: a.schemaName,
      userId: '',
    } as unknown as TenantContext;
    const sent = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockResolvedValue(undefined);
    const mailed = async () => {
      sent.mockClear();
      await app.get(TenantDbService).withTenantDb(context, (tx) =>
        app.get(TaskNotificationsHandler).handle(
          {
            id: randomUUID(),
            type: TASK_EVENTS.created,
            actorId: null,
            payload: { taskId },
          } as never,
          { tenant: context, tx },
        ),
      );
      return sent.mock.calls.map((c) => c[1]);
    };
    expect(await mailed()).toContain(email);
    await login(a, email, 'MemberPass123!').expect(201);
    await send('patch', `/Users/${id}`, active(false)).expect(200);
    expect(await mailed()).not.toContain(email);

    // The same for someone removed by hand.
    await send('patch', `/Users/${id}`, active(true)).expect(200);
    expect(await mailed()).toContain(email);
    await http('delete', `/tenants/members/${id}`, ownerA).expect(200);
    await scim('delete', `/Users/${id}`).expect(204);
    expect(await mailed()).not.toContain(email);
    sent.mockRestore();
  });

  it('stops at once when disconnected', async () => {
    await http('delete', '/tenants/scim-token', ownerB).expect(200);
    await scim('get', '/Users', scimB).expect(401);
  });
});
