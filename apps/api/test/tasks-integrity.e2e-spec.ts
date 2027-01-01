import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { StorageService } from '../src/core/storage/storage.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import {
  DigestService,
  type AccessCheck,
} from '../src/modules/notifications/digest.service';
import { TaskPortfoliosService } from '../src/modules/tasks/task-portfolios.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

/** Edits that used to lose data or widen who sees a task. */
describe('Task integrity (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let person = '';
  let personId = '';
  let open = '';
  let secret = '';

  const http = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    as = owner,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const project = async (code: string, visibility = 'open') =>
    (
      await http('post', '/tasks/projects')
        .send({ name: code, code, visibility })
        .expect(201)
    ).body.id as string;
  const newTask = async (extra: object = {}) =>
    (
      await http('post', '/tasks')
        .send({ projectId: open, title: 'T', ...extra })
        .expect(201)
    ).body.id as string;
  const edit = (id: string, body: object, as = owner) =>
    http('patch', `/tasks/${id}`, as).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `p-${tenant.slug}@e2e.test`;
    await http('post', '/auth/users')
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    person = await login(email, 'MemberPass123!');
    open = await project('OPN');
    secret = await project('SEC', 'private');
    personId = (
      await http('get', `/tasks/projects/${secret}/members`).expect(200)
    ).body.find((p: { email: string }) => p.email === email).userId;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('restricts work placed under a restricted task, and what is below it', async () => {
    const epic = await newTask({ type: 'epic' });
    const story = await newTask({ type: 'story' });
    const sub = await newTask({ type: 'subtask', parentId: story });
    await http('put', `/tasks/${epic}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);
    await http('get', `/tasks/${story}`, person).expect(200);
    await edit(story, { parentId: epic }).expect(200);
    for (const id of [story, sub])
      await http('get', `/tasks/${id}`, person).expect(404);
  });

  it('restricts existing subtasks, leaving those with their own people alone', async () => {
    const parent = await newTask({ type: 'story' });
    const plain = await newTask({ type: 'subtask', parentId: parent });
    const own = await newTask({ type: 'subtask', parentId: parent });
    await http('put', `/tasks/${own}/access`)
      .send({ restricted: true, userIds: [personId] })
      .expect(200);
    await http('put', `/tasks/${parent}/access`)
      .send({ restricted: true, userIds: [] })
      .expect(200);
    await http('get', `/tasks/${plain}`, person).expect(404);
    await http('get', `/tasks/${own}`, person).expect(200);
  });

  it('needs a manager to move a task out of a private project', async () => {
    const id = await newTask({ projectId: secret });
    const join = (role: string) =>
      http('put', `/tasks/projects/${secret}/members`)
        .send({ userId: personId, role })
        .expect(200);
    await join('member');
    await edit(id, { title: 'Still mine to edit' }, person).expect(200);
    await edit(id, { projectId: open }, person).expect(403);
    await join('manager');
    await edit(id, { projectId: open }, person).expect(200);
    await http(
      'delete',
      `/tasks/projects/${secret}/members/${personId}`,
    ).expect(200);
  });

  it('does not move a task into an archived project', async () => {
    const shut = await project('OLD');
    await http('put', `/tasks/projects/${shut}/archive`)
      .send({ archived: true })
      .expect(200);
    await edit(await newTask(), { projectId: shut }).expect(409);
  });

  it('keeps the links of a private project that is only renamed', async () => {
    const id = await newTask({ projectId: secret });
    await http('put', `/tasks/${id}/projects/${open}`).expect(200);
    await http('patch', `/tasks/projects/${secret}`)
      .send({ name: 'Renamed', visibility: 'private' })
      .expect(200);
    expect(
      (await http('get', `/tasks/${id}/projects`).expect(200)).body,
    ).toHaveLength(1);
  });

  it('keeps the portfolio projects its editor cannot see', async () => {
    const { id } = (
      await http('post', '/tasks/portfolios')
        .send({ name: 'All', projectIds: [open, secret] })
        .expect(201)
    ).body as { id: string };
    await app.get(TaskPortfoliosService).update(
      {
        tenantId: tenant.tenantId,
        tenantSlug: tenant.slug,
        schemaName: tenant.schemaName,
        userId: personId,
        role: 'member',
        roleKey: 'member',
      } as TenantContext,
      id,
      { name: 'All', description: 'New', projectIds: [] },
    );
    const [portfolio] = (await http('get', '/tasks/portfolios').expect(200))
      .body;
    expect(portfolio.projects.map((p: { id: string }) => p.id)).toEqual([
      secret,
    ]);
  });

  it('closes a sprint only through its own action, and lets nothing in after', async () => {
    const sprint = (
      await http('post', '/tasks/sprints')
        .send({ projectId: open, name: 'S1' })
        .expect(201)
    ).body.id;
    const save = (body: object) =>
      http('patch', `/tasks/sprints/${sprint}`).send(body);
    const done = await newTask({ sprintId: sprint, status: 'done' });
    await http('post', '/tasks/sprints')
      .send({ projectId: open, name: 'S2', status: 'closed' })
      .expect(409);
    await save({ status: 'closed' }).expect(409);
    await http('post', `/tasks/sprints/${sprint}/close`).send({}).expect(201);
    await save({ status: 'closed', name: 'Renamed' }).expect(200);
    await edit(await newTask(), { sprintId: sprint }).expect(409);
    await edit(done, { sprintId: sprint, title: 'Kept' }).expect(200);
  });

  it('is not blocked by archived work', async () => {
    const flow = await project('BLK');
    const statuses = (
      await http('get', `/tasks/statuses?projectId=${flow}`).expect(200)
    ).body as Array<{ id: string; key: string }>;
    await http(
      'patch',
      `/tasks/statuses/${statuses.find((s) => s.key === 'done')!.id}`,
    )
      .send({ requirements: ['blockersDone'] })
      .expect(200);
    const blocker = await newTask({ projectId: flow });
    const blocked = await newTask({ projectId: flow });
    await http('post', `/tasks/${blocker}/links`)
      .send({ targetTaskId: blocked, type: 'blocks' })
      .expect(201);
    await edit(blocked, { status: 'done' }).expect(409);
    await http('post', `/tasks/${blocker}/archive`)
      .send({ archived: true })
      .expect(201);
    await edit(blocked, { status: 'done' }).expect(200);
  });

  it('counts a status in its new category in the flow chart', async () => {
    const flow = await project('CAT');
    const status = (
      await http('post', '/tasks/statuses')
        .send({ projectId: flow, name: 'Released', category: 'in_progress' })
        .expect(201)
    ).body as { id: string; key: string };
    await newTask({ projectId: flow, status: status.key });
    const today = async () =>
      (
        await http('get', `/tasks/projects/${flow}/reports`).expect(200)
      ).body.flow.at(-1);
    expect(await today()).toMatchObject({ inProgress: 1, done: 0 });
    await http('patch', `/tasks/statuses/${status.id}`)
      .send({ category: 'done' })
      .expect(200);
    expect(await today()).toMatchObject({ inProgress: 0, done: 1 });
  });

  it('deletes the stored files of deleted tasks', async () => {
    const storage = app.get(StorageService);
    const deleted = jest.spyOn(storage, 'deleteFile');
    const withFile = async () => {
      const id = await newTask();
      await http('post', `/tasks/${id}/attachments`)
        .attach('file', Buffer.from('x'), {
          filename: 'a.txt',
          contentType: 'text/plain',
        })
        .expect(201);
      return id;
    };
    const one = await withFile();
    const two = await withFile();
    await http('delete', `/tasks/${one}`).expect(200);
    await http('post', '/tasks/bulk-delete')
      .send({ ids: [two] })
      .expect(201);
    const keys = deleted.mock.calls.map(([key]) => key);
    expect(keys).toHaveLength(2);
    for (const key of keys)
      await expect(storage.getFileBuffer(key)).rejects.toThrow();
    deleted.mockRestore();
  });

  it('records a change of group in the history', async () => {
    const release = (
      await http('post', '/tasks/groupings')
        .send({ projectId: open, kind: 'release', name: '2.0' })
        .expect(201)
    ).body.id;
    const id = await newTask();
    await edit(id, { releaseId: release }).expect(200);
    const detail = await http('get', `/tasks/${id}`).expect(200);
    expect(JSON.stringify(detail.body.activity)).toContain('release');
  });

  it('lets a digest mention requests and exports to members only', async () => {
    const { checks } = app.get<unknown>(DigestService) as {
      checks: Map<string, AccessCheck>;
    };
    const ask = (userId: string, link: string) =>
      app
        .get(TenantDbService)
        .withTenantDb(tenant, (db) =>
          checks.get('tasks')?.(db, tenant.tenantId, userId, link),
        );
    for (const link of ['/tasks/requests', '/tasks/exports']) {
      expect(await ask(personId, link)).toBe(true);
      expect(await ask('00000000-0000-4000-8000-000000000000', link)).toBe(
        false,
      );
    }
    expect(await ask(personId, '/tasks/OPN-999999')).toBe(false);
  });
});
