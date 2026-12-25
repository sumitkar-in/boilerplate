import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('HR access (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let member: string;
  let memberId: string;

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
  const hire = (name: string, extra: object = {}) =>
    send(owner, 'post', '/employees', {
      name,
      phone: '+15550004444',
      email: `${name}-${tenant.slug}@e2e.test`,
      ...extra,
    });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['employees', 'people'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    const password = 'MemberPass123!';
    await send(owner, 'post', '/auth/users', {
      email,
      password,
      role: 'member',
    }).expect(201);
    member = await login(email, password);
    memberId = (
      JSON.parse(Buffer.from(member.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('resolves self by the administrator link only', async () => {
    const mine = await hire('linked').expect(201);
    const link = `/people/profiles/${mine.body.id}/user-link`;
    await send(member, 'get', '/people/me').expect(404);
    await send(member, 'put', link, { userId: memberId }).expect(403);
    await send(owner, 'put', link, { userId: memberId }).expect(200);
    const stored = await send(owner, 'get', link).expect(200);
    expect(stored.body.userId).toBe(memberId);
    await send(member, 'get', link).expect(403);
    const me = await send(member, 'get', '/people/me').expect(200);
    expect(me.body.id).toBe(mine.body.id);
    await send(owner, 'put', link, {
      userId: '00000000-0000-4000-8000-000000000000',
    }).expect(400);
  });

  it('keeps HR notes and background from members', async () => {
    const e = await send(owner, 'get', '/employees').expect(200);
    const id = (e.body as { rows: { id: string }[] }).rows[0].id;
    await send(member, 'get', `/people/profiles/${id}/notes`).expect(403);
    await send(member, 'get', `/people/profiles/${id}/background`).expect(403);
  });

  it('does not let a member decide who reports to whom', async () => {
    const boss = await hire('boss').expect(201);
    const other = await hire('other').expect(201);
    await send(member, 'patch', `/employees/${other.body.id}`, {
      managerId: boss.body.id,
    }).expect(403);
    await send(member, 'post', '/employees', {
      name: 'sneaky',
      phone: '+15550005555',
      email: `sneaky-${tenant.slug}@e2e.test`,
      managerId: boss.body.id,
    }).expect(403);
    await send(member, 'patch', `/employees/${other.body.id}`, {
      name: 'renamed',
    }).expect(200);
    await send(owner, 'patch', `/employees/${other.body.id}`, {
      managerId: boss.body.id,
    }).expect(200);
  });

  it('never changes the role of a login an employee record matches', async () => {
    await send(member, 'post', '/employees', {
      name: 'impostor',
      phone: '+15550006666',
      email: tenant.ownerEmail,
    }).expect(201);
    // Still the owner: only an administrator may read settings for members.
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const boss = await hire('after').expect(201);
    await send(owner, 'put', `/people/profiles/${boss.body.id}/user-link`, {
      userId: null,
    }).expect(200);
  });

  it('keeps an employee who has HR records', async () => {
    const kept = await hire('kept').expect(201);
    const gone = await hire('gone').expect(201);
    await send(owner, 'put', `/people/profiles/${kept.body.id}/personal`, {
      gender: 'male',
    }).expect(200);
    await send(owner, 'delete', `/employees/${kept.body.id}`).expect(409);
    await send(owner, 'delete', `/employees/${gone.body.id}`).expect(200);
  });
});
