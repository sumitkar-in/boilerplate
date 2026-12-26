import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { drainEvents } from './utils/drain-events';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Employee self-service: my profile (e2e)', () => {
  let app: INestApplication;
  let tenant: TestTenant;
  let admin: string;
  let staff: string;
  let employeeId: string;
  let otherId: string;
  const http = () => request(app.getHttpServer());
  const call = (
    token: string,
    method: 'get' | 'post' | 'put' | 'patch',
    path: string,
    body?: object,
  ) => {
    const r = http()
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`);
    return body ? r.send(body) : r;
  };
  const me = (method: 'get' | 'post' | 'put', path: string, body?: object) =>
    call(staff, method, `/people/me${path}`, body);
  const upload = (token: string, path: string, title: string) =>
    call(token, 'post', path)
      .field('category', 'identity')
      .field('title', title)
      .attach('file', Buffer.from('%PDF-1.4 test'), {
        filename: 'a.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
  const hire = async (name: string, email: string) =>
    (
      await call(admin, 'post', '/employees', {
        name,
        email,
        phone: '+10000000000',
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['people', 'employees'] });
    admin = (
      await http()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    const email = `ravi-${tenant.slug}@e2e.test`;
    employeeId = await hire('Ravi', email);
    otherId = await hire('Other', `other-${tenant.slug}@e2e.test`);
    const { inviteToken } = (
      await call(admin, 'post', '/auth/invites', {
        email,
        role: 'member',
      }).expect(201)
    ).body as { inviteToken: string };
    staff = (
      await http()
        .post('/api/v1/auth/invites/accept')
        .set('x-tenant-id', tenant.slug)
        .send({ token: inviteToken, password: 'StaffPass1!' })
        .expect(201)
    ).body.accessToken as string;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses a login that is not linked to an employee', async () => {
    await me('get', '/profile').expect(404);
    await me('get', '/documents').expect(404);
    const members = (await call(admin, 'get', '/tenants/members')).body
      .rows as Array<{ userId: string; email: string }>;
    const { userId } = members.find((m) => m.email.startsWith('ravi-'))!;
    await call(admin, 'put', `/people/profiles/${employeeId}/user-link`, {
      userId,
    }).expect(200);
    expect((await me('get', '/profile').expect(200)).body.name).toBe('Ravi');
  });

  it('lets them change personal and contact details', async () => {
    await me('put', '/phone', { phone: '+19999999999' }).expect(200);
    expect((await me('get', '/profile')).body.phone).toBe('+19999999999');
    await me('put', '/personal', { gender: 'male' }).expect(200);
    await me('put', '/address', {
      kind: 'current',
      line1: '1 Road',
      city: 'Pune',
      country: 'IN',
    }).expect(200);
    const record = (await me('get', '/personal').expect(200)).body;
    expect(record.addresses).toHaveLength(1);
  });

  it('holds even the first bank entry, and refuses other numbers', async () => {
    await me('put', '/bank', { kind: 'tax_id', value: 'ABCDE1234F' }).expect(
      400,
    );
    const saved = await me('put', '/bank', {
      kind: 'bank_account',
      value: '123456789012',
    }).expect(200);
    expect(saved.body.pending).toBe(true);
    const bank = (await me('get', '/bank').expect(200)).body;
    expect(bank.stored).toEqual([]);
    expect(bank.pending[0].to).toContain('9012');
    expect(JSON.stringify(bank)).not.toContain('123456789012');
  });

  it('stores a held first entry once a second person approves it', async () => {
    const inbox = (await call(admin, 'get', '/approvals/inbox').expect(200))
      .body.rows as Array<{ id: string }>;
    expect(inbox).toHaveLength(1);
    await call(
      admin,
      'post',
      `/approvals/requests/${inbox[0].id}/approve`,
      {},
    ).expect(200);
    await drainEvents(app, tenant);
    const bank = (await me('get', '/bank').expect(200)).body;
    expect(bank.stored[0].value).toContain('9012');
    expect(bank.pending).toEqual([]);
  });

  it("shows their own uploads, and HR's files only once shared", async () => {
    await upload(staff, '/people/me/documents', 'Mine');
    const hrFile = (
      await upload(
        admin,
        `/people/profiles/${employeeId}/documents`,
        'Appraisal',
      )
    ).body.id as string;
    const theirs = (
      await upload(admin, `/people/profiles/${otherId}/documents`, 'Theirs')
    ).body.id as string;
    const titles = async () =>
      (await me('get', '/documents').expect(200)).body
        .map((d: { title: string }) => d.title)
        .sort();
    expect(await titles()).toEqual(['Mine']);
    await me('get', `/documents/${hrFile}`).expect(404);
    await me('get', `/documents/${theirs}`).expect(404);
    const share = `/people/profiles/${employeeId}/documents/${hrFile}/share`;
    await call(staff, 'patch', share, { shared: true }).expect(403);
    await call(admin, 'patch', share, { shared: true }).expect(200);
    expect(await titles()).toEqual(['Appraisal', 'Mine']);
    await me('get', `/documents/${hrFile}`).expect(200);
  });
});
