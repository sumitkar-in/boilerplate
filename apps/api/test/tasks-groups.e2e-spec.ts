import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('User groups and project access through them (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let person: string;
  let personId: string;
  let projectId: string;
  let taskId: string;
  let groupId: string;

  const server = () => request(app.getHttpServer());
  const http = (
    token: string,
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
  ) =>
    server()[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `grouped-${tenant.slug}@e2e.test`;
    const password = 'MemberPass1!';
    const invite = await http(owner, 'post', '/auth/invites')
      .send({ email, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', tenant.slug)
      .send({ token: invite.body.inviteToken, password, fullName: 'Grouped' })
      .expect(201);
    person = await login(email, password);
    personId = (
      await http(owner, 'get', '/groups/people').expect(200)
    ).body.find((p: { email: string }) => p.email === email).userId;
    projectId = (
      await http(owner, 'post', '/tasks/projects')
        .send({ name: 'Closed', code: 'CLS', visibility: 'private' })
        .expect(201)
    ).body.id;
    taskId = (
      await http(owner, 'post', '/tasks')
        .send({ projectId, title: 'Inside' })
        .expect(201)
    ).body.id;
    groupId = (
      await http(owner, 'post', '/groups').send({ name: 'Crew' }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const listed = async () =>
    (await http(person, 'get', '/tasks?limit=50').expect(200)).body.rows.map(
      (r: { id: string }) => r.id,
    );
  const give = (role: string) =>
    http(owner, 'put', `/tasks/projects/${projectId}/groups`)
      .send({ groupId, role })
      .expect(200);
  const members = (userIds: string[]) =>
    http(owner, 'put', `/groups/${groupId}/members`)
      .send({ userIds })
      .expect(200);

  it('is managed by owners and admins only, with people of this company', async () => {
    await http(person, 'get', '/groups').expect(403);
    await http(person, 'post', '/groups').send({ name: 'Mine' }).expect(403);
    await http(owner, 'post', '/groups').send({ name: 'crew' }).expect(409);
    await http(owner, 'put', `/groups/${groupId}/members`)
      .send({ userIds: ['00000000-0000-4000-8000-000000000000'] })
      .expect(400);
  });

  it('does not list someone who has left the company', async () => {
    const email = `leaver-${tenant.slug}@e2e.test`;
    const invite = await http(owner, 'post', '/auth/invites')
      .send({ email, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', tenant.slug)
      .send({
        token: invite.body.inviteToken,
        password: 'MemberPass1!',
        fullName: 'Leaver',
      })
      .expect(201);
    const leaver = (
      await http(owner, 'get', '/groups/people').expect(200)
    ).body.find((p: { email: string }) => p.email === email).userId;
    await members([leaver]);
    await http(owner, 'delete', `/tenants/members/${leaver}`).expect(200);
    const listedIds = (await http(owner, 'get', '/groups').expect(200)).body[0]
      .userIds;
    expect(listedIds).toEqual([]);
    await members(listedIds);
  });

  it('lets a group into a private project with its role', async () => {
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    await members([personId]);
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    await give('viewer');
    expect(await listed()).toEqual([taskId]);
    await http(person, 'patch', `/tasks/${taskId}`)
      .send({ title: 'x' })
      .expect(403);
    await give('member');
    await http(person, 'patch', `/tasks/${taskId}`)
      .send({ title: 'Edited' })
      .expect(200);
  });

  it('takes the higher of the direct and the group role', async () => {
    await http(owner, 'put', `/tasks/projects/${projectId}/members`)
      .send({ userId: personId, role: 'viewer' })
      .expect(200);
    await http(person, 'patch', `/tasks/${taskId}`)
      .send({ title: 'Still' })
      .expect(200);
    await http(
      owner,
      'delete',
      `/tasks/projects/${projectId}/members/${personId}`,
    ).expect(200);
  });

  it('lets a group manager past a restriction', async () => {
    await http(owner, 'put', `/tasks/${taskId}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    expect(await listed()).toEqual([]);
    await give('manager');
    await http(person, 'get', `/tasks/${taskId}`).expect(200);
    expect(await listed()).toEqual([taskId]);
  });

  it('ends the access when the person leaves or the group is deleted', async () => {
    await members([]);
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    await members([personId]);
    await http(person, 'get', `/tasks/${taskId}`).expect(200);
    await http(owner, 'delete', `/groups/${groupId}`).expect(200);
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    expect(await listed()).toEqual([]);
  });
});
