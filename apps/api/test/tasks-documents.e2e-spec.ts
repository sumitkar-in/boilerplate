import type { TaskDocumentLink } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Documents on tasks (e2e)', () => {
  let app: INestApplication<App>;
  const tenants: TestTenant[] = [];

  const server = () => request(app.getHttpServer());
  const open = async (features: string[]) => {
    const tenant = await provisionTestTenant({ features });
    tenants.push(tenant);
    const token = (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    return (method: 'get' | 'post' | 'delete', url: string) =>
      server()[method](`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  };
  type Http = Awaited<ReturnType<typeof open>>;
  const newTask = async (http: Http) => {
    const projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Docs', code: 'DC' })
        .expect(201)
    ).body.id as string;
    return (
      await http('post', '/tasks')
        .send({ projectId, title: 'read me' })
        .expect(201)
    ).body.id as string;
  };

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    for (const tenant of tenants) await teardownTestTenant(tenant);
    await app.close();
  });

  it('links, lists and unlinks pages, never across tenants', async () => {
    const mine = await open(['tasks', 'documents']);
    const spaceId = (
      await mine('post', '/documents/spaces')
        .send({ key: 'ENG', name: 'Engineering' })
        .expect(201)
    ).body.id as string;
    const pageId = (
      await mine('post', '/documents/pages')
        .send({ spaceId, title: 'Runbook', content: 'x' })
        .expect(201)
    ).body.id as string;
    const taskId = await newTask(mine);
    const path = `/tasks/${taskId}/documents`;
    await mine('post', path).send({ documentId: pageId }).expect(201);
    await mine('post', path).send({ documentId: pageId }).expect(201);
    await mine('post', path)
      .send({ documentId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);
    const listed = (await mine('get', path).expect(200))
      .body as TaskDocumentLink[];
    expect(listed).toEqual([
      expect.objectContaining({ id: pageId, title: 'Runbook' }),
    ]);

    const other = await open(['tasks', 'documents']);
    await other('get', path).expect(404);
    const theirs = await newTask(other);
    await other('post', `/tasks/${theirs}/documents`)
      .send({ documentId: pageId })
      .expect(404);

    await mine('delete', `${path}/${pageId}`).expect(200);
    expect((await mine('get', path).expect(200)).body).toEqual([]);
  });

  it('shows nothing where Documents is off', async () => {
    const http = await open(['tasks']);
    const path = `/tasks/${await newTask(http)}/documents`;
    expect((await http('get', path).expect(200)).body).toEqual([]);
    await http('post', path)
      .send({ documentId: '00000000-0000-4000-8000-000000000000' })
      .expect(404);
  });
});
