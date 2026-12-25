import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task sections, milestones, releases and folders (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let projectId: string;

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    as = token,
  ) =>
    server()
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${as}`);
  const login = async (t: TestTenant) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
  const group = async (kind: string, name: string, id = projectId) =>
    (
      await http('post', '/groupings')
        .send({ projectId: id, kind, name, dueDate: '2027-01-31' })
        .expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    other = await provisionTestTenant({ features: ['tasks'] });
    token = await login(tenant);
    otherToken = await login(other);
    projectId = (
      await http('post', '/projects')
        .send({ name: 'Rel', code: 'REL', folder: 'Products' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('files a project in a folder', async () => {
    const list = await http('get', '/projects').expect(200);
    expect(list.body).toContainEqual(
      expect.objectContaining({ id: projectId, folder: 'Products' }),
    );
  });

  it('counts progress toward a milestone and filters by it', async () => {
    const milestone = await group('milestone', 'Beta');
    const release = await group('release', '1.0');
    const make = (title: string, extra: object) =>
      http('post', '')
        .send({ projectId, title, ...extra })
        .expect(201);
    await make('a', { milestoneId: milestone, releaseId: release });
    await make('b', { milestoneId: milestone, status: 'done' });
    await make('c', {});
    const rows = await http('get', `/groupings?projectId=${projectId}`).expect(
      200,
    );
    expect(rows.body).toMatchObject([
      { name: 'Beta', total: 2, done: 1 },
      { name: '1.0', total: 1, done: 0 },
    ]);
    const list = await http('get', `?milestoneId=${milestone}`).expect(200);
    expect(list.body.total).toBe(2);
    await http('patch', `/groupings/${milestone}`)
      .send({ done: true })
      .expect(200);
    await http('delete', `/groupings/${milestone}`).expect(200);
    expect((await http('get', '').expect(200)).body.total).toBe(3);
  });

  it('keeps a group to its own project, kind and company', async () => {
    const section = await group('section', 'Doing');
    await http('post', '/groupings')
      .send({ projectId, kind: 'section', name: 'doing' })
      .expect(409);
    await http('post', '')
      .send({ projectId, title: 'x', milestoneId: section })
      .expect(409);
    const elsewhere = (
      await http('post', '/projects')
        .send({ name: 'Else', code: 'ELS' })
        .expect(201)
    ).body.id;
    await http('post', '')
      .send({ projectId: elsewhere, title: 'x', sectionId: section })
      .expect(409);
    const moved = await http('post', '')
      .send({ projectId, title: 'm', sectionId: section })
      .expect(201);
    const after = await http('patch', `/${moved.body.id}`)
      .send({ projectId: elsewhere })
      .expect(200);
    expect(after.body.sectionId).toBeNull();
    await http('get', `/groupings?projectId=${projectId}`, otherToken).expect(
      404,
    );
    await http('delete', `/groupings/${section}`, otherToken).expect(404);
  });
});
