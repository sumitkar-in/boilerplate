import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Private task projects (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let member: string;
  let memberId: string;
  let projectId: string;
  let taskId: string;
  let taskKey: string;

  const server = () => request(app.getHttpServer());
  const as = (
    token: string,
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
  ) =>
    server()
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${token}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const letIn = (role: string) =>
    as(owner, 'put', `/projects/${projectId}/members`)
      .send({ userId: memberId, role })
      .expect(200);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    const password = 'MemberPass1!';
    const invite = await server()
      .post('/api/v1/auth/invites')
      .set('Authorization', `Bearer ${owner}`)
      .send({ email, role: 'member' })
      .expect(201);
    await server()
      .post('/api/v1/auth/invites/accept')
      .set('x-tenant-id', tenant.slug)
      .send({
        token: invite.body.inviteToken,
        password,
        fullName: 'A Member',
      })
      .expect(201);
    member = await login(email, password);
    projectId = (
      await as(owner, 'post', '/projects')
        .send({ name: 'Secret', code: 'SEC', visibility: 'private' })
        .expect(201)
    ).body.id;
    const created = await as(owner, 'post', '')
      .send({ projectId, title: 'Hidden work' })
      .expect(201);
    ({ id: taskId, taskKey } = created.body);
    memberId = (
      await as(owner, 'get', `/projects/${projectId}/members`).expect(200)
    ).body.find((p: { email: string }) => p.email === email).userId;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('shows nothing of it to someone outside', async () => {
    const projects = await as(member, 'get', '/projects').expect(200);
    expect(projects.body.map((p: { id: string }) => p.id)).not.toContain(
      projectId,
    );
    const list = await as(member, 'get', '').expect(200);
    expect(list.body.total).toBe(0);
    const named = await as(member, 'get', `?projectId=${projectId}`).expect(
      200,
    );
    expect(named.body.total).toBe(0);
    await as(member, 'get', `/${taskId}`).expect(404);
    await as(member, 'get', `/by-key/${taskKey}`).expect(404);
    for (const path of ['statuses', 'sprints', 'custom-fields'])
      expect(
        (await as(member, 'get', `/${path}?projectId=${projectId}`).expect(200))
          .body,
      ).toEqual([]);
  });

  it('takes no writes from outside', async () => {
    await as(member, 'post', '')
      .send({ projectId, title: 'sneak' })
      .expect(404);
    await as(member, 'patch', `/${taskId}`).send({ title: 'x' }).expect(404);
    await as(member, 'delete', `/${taskId}`).expect(404);
    await as(member, 'post', `/${taskId}/comments`)
      .send({ body: 'hi' })
      .expect(404);
    await as(member, 'post', `/${taskId}/time-logs`)
      .send({ minutes: 5, spentOn: '2026-12-01' })
      .expect(404);
    const bulk = await as(member, 'post', '/bulk-delete')
      .send({ ids: [taskId] })
      .expect(201);
    expect(bulk.body.deleted).toBe(0);
    await as(member, 'get', `/projects/${projectId}/members`).expect(404);
    await as(member, 'put', `/projects/${projectId}/members`)
      .send({ userId: memberId, role: 'manager' })
      .expect(404);
    await as(owner, 'get', `/${taskId}`).expect(200);
  });

  it('hides a link to it from an open task', async () => {
    const open = (
      await as(owner, 'post', '/projects')
        .send({ name: 'Open', code: 'OPN' })
        .expect(201)
    ).body.id;
    const other = (
      await as(owner, 'post', '')
        .send({ projectId: open, title: 'Public' })
        .expect(201)
    ).body.id;
    await as(owner, 'post', `/${other}/links`)
      .send({ targetTaskId: taskId, type: 'relates' })
      .expect(201);
    expect(
      (await as(member, 'get', `/${other}`).expect(200)).body.links,
    ).toEqual([]);
    await as(member, 'post', `/${other}/links`)
      .send({ targetTaskId: taskId, type: 'blocks' })
      .expect(404);
  });

  it('lets a viewer read and a member work, and neither manage', async () => {
    await letIn('viewer');
    await as(member, 'get', `/${taskId}`).expect(200);
    await as(member, 'patch', `/${taskId}`).send({ title: 'x' }).expect(403);
    await letIn('member');
    await as(member, 'patch', `/${taskId}`).send({ title: 'x' }).expect(200);
    await as(member, 'patch', `/projects/${projectId}`)
      .send({ visibility: 'open' })
      .expect(403);
    await as(member, 'get', `/projects/${projectId}/members`).expect(403);
  });

  it('makes whoever closes an older project its manager', async () => {
    const id = (
      await as(owner, 'post', '/projects')
        .send({ name: 'Older', code: 'OLD' })
        .expect(201)
    ).body.id;
    await as(owner, 'delete', `/projects/${id}/members/${memberId}`).expect(
      404,
    );
    await as(member, 'patch', `/projects/${id}`)
      .send({ visibility: 'private' })
      .expect(200);
    await as(member, 'get', `/projects/${id}/members`).expect(200);
  });

  it('closes the door again, and keeps a manager', async () => {
    await as(
      owner,
      'delete',
      `/projects/${projectId}/members/${memberId}`,
    ).expect(200);
    await as(member, 'get', `/${taskId}`).expect(404);
    const me = (
      await as(owner, 'get', `/projects/${projectId}/members`).expect(200)
    ).body.find((p: { role: string | null }) => p.role === 'manager').userId;
    await as(owner, 'delete', `/projects/${projectId}/members/${me}`).expect(
      409,
    );
  });

  it('tells each person what they may do in a project', async () => {
    const access = async (token: string) =>
      (await as(token, 'get', '/projects').expect(200)).body.find(
        (p: { id: string }) => p.id === projectId,
      )?.access;
    for (const [role, level] of [
      ['viewer', 'view'],
      ['member', 'edit'],
      ['manager', 'manage'],
    ]) {
      await letIn(role);
      expect(await access(member)).toBe(level);
    }
    expect(await access(owner)).toBe('manage');
  });

  it('refuses text that cannot be stored instead of failing', async () => {
    await as(owner, 'post', '')
      .send({ projectId, title: 'a\u0000b' })
      .expect(400);
    await as(owner, 'get', '?search=a%00b').expect(400);
  });
});
