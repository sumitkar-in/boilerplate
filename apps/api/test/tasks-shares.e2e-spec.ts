import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Tasks shown in other projects (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let person: string;
  let personId: string;
  let home: string;
  let other: string;
  let taskId: string;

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
  const project = async (code: string) =>
    (
      await http(owner, 'post', '/tasks/projects')
        .send({ name: code, code, visibility: 'private' })
        .expect(201)
    ).body.id as string;
  const join = (projectId: string, role: string) =>
    http(owner, 'put', `/tasks/projects/${projectId}/members`)
      .send({ userId: personId, role })
      .expect(200);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `shared-${tenant.slug}@e2e.test`;
    const password = 'MemberPass1!';
    const invite = await http(owner, 'post', '/auth/invites')
      .send({ email, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', tenant.slug)
      .send({ token: invite.body.inviteToken, password, fullName: 'Guest' })
      .expect(201);
    person = await login(email, password);
    home = await project('HOM');
    other = await project('OTH');
    personId = (
      await http(owner, 'get', `/tasks/projects/${home}/members`).expect(200)
    ).body.find((p: { email: string }) => p.email === email).userId;
    await join(other, 'member');
    taskId = (
      await http(owner, 'post', '/tasks')
        .send({ projectId: home, title: 'Shown' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const ids = async () =>
    (await http(person, 'get', '/tasks?limit=50').expect(200)).body.rows.map(
      (r: { id: string }) => r.id,
    );

  it('lets the other project view it and nothing more', async () => {
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    await http(owner, 'put', `/tasks/${taskId}/projects/${other}`).expect(200);
    expect(await ids()).toEqual([taskId]);
    const seen = await http(person, 'get', `/tasks/${taskId}`).expect(200);
    expect(seen.body).toMatchObject({ homeHidden: true, statusName: 'To do' });
    await http(person, 'patch', `/tasks/${taskId}`)
      .send({ title: 'x' })
      .expect(403);
    await http(person, 'post', `/tasks/${taskId}/comments`)
      .send({ body: 'hi' })
      .expect(403);
    const shown = await http(
      person,
      'get',
      `/tasks/projects/${other}/shown`,
    ).expect(200);
    expect(shown.body).toMatchObject([{ id: taskId, statusName: 'To do' }]);
  });

  it('never gets past a restriction', async () => {
    await http(owner, 'put', `/tasks/${taskId}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
    expect(await ids()).toEqual([]);
    await http(owner, 'put', `/tasks/${taskId}/access`)
      .send({ restricted: false, userIds: [] })
      .expect(200);
  });

  it('needs a manager to publish from a private project', async () => {
    await join(home, 'member');
    const third = await project('THR');
    await join(third, 'member');
    await http(person, 'put', `/tasks/${taskId}/projects/${third}`).expect(403);
    await http(
      owner,
      'delete',
      `/tasks/projects/${home}/members/${personId}`,
    ).expect(200);
  });

  it('can be taken out by the project showing it, ending the access', async () => {
    await http(person, 'delete', `/tasks/${taskId}/projects/${other}`).expect(
      200,
    );
    await http(person, 'get', `/tasks/${taskId}`).expect(404);
  });

  it('drops the link when the task moves there', async () => {
    await http(owner, 'put', `/tasks/${taskId}/projects/${other}`).expect(200);
    await http(owner, 'patch', `/tasks/${taskId}`)
      .send({ projectId: other })
      .expect(200);
    expect(
      (await http(owner, 'get', `/tasks/${taskId}/projects`).expect(200)).body,
    ).toEqual([]);
  });

  it('ends every link when the home project turns private or the task moves into one', async () => {
    const open = (
      await http(owner, 'post', '/tasks/projects')
        .send({ name: 'Open', code: 'OPL' })
        .expect(201)
    ).body.id;
    const row = (
      await http(owner, 'post', '/tasks')
        .send({ projectId: open, title: 'Linked' })
        .expect(201)
    ).body.id;
    const links = async () =>
      (await http(owner, 'get', `/tasks/${row}/projects`).expect(200)).body;
    await http(owner, 'put', `/tasks/${row}/projects/${other}`).expect(200);
    await http(owner, 'patch', `/tasks/projects/${open}`)
      .send({ visibility: 'private' })
      .expect(200);
    expect(await links()).toEqual([]);
    await http(owner, 'put', `/tasks/${row}/projects/${other}`).expect(200);
    await http(owner, 'patch', `/tasks/${row}`)
      .send({ projectId: home })
      .expect(200);
    expect(await links()).toEqual([]);
  });
});
