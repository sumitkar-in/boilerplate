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
    tenant = await provisionTestTenant({
      features: ['departments', 'employees', 'tasks'],
    });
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

  const list = async (query: string) =>
    (await http('get', `/tasks?${query}`).expect(200)).body as {
      rows: { id: string; priority: string; status: string; type: string }[];
      total: number;
    };

  it('changes one custom field without erasing the others', async () => {
    const field = async (label: string) =>
      (
        await http('post', '/tasks/custom-fields')
          .send({ projectId: open, label, type: 'text' })
          .expect(201)
      ).body.fieldKey as string;
    const [a, b] = [await field('Alpha'), await field('Beta')];
    const id = await newTask({ customFields: { [a]: '1', [b]: '2' } });
    const stored = async () =>
      (await http('get', `/tasks/${id}`).expect(200)).body.customFields;
    await edit(id, { customFields: { [a]: '9' } }).expect(200);
    expect(await stored()).toEqual({ [a]: '9', [b]: '2' });
    await Promise.all([
      edit(id, { customFields: { [a]: 'x' } }).expect(200),
      edit(id, { customFields: { [b]: 'y' } }).expect(200),
    ]);
    expect(await stored()).toEqual({ [a]: 'x', [b]: 'y' });
    await edit(id, { customFields: { [a]: '' } }).expect(200);
    expect(await stored()).toEqual({ [b]: 'y' });
  });

  it('sorts priority, type and status by their order, not their spelling', async () => {
    const projectId = await project('SRT');
    for (const priority of ['medium', 'urgent', 'lowest', 'high', 'low'])
      await newTask({ projectId, priority });
    await newTask({ projectId, type: 'epic', status: 'done' });
    await newTask({ projectId, type: 'bug', status: 'in_progress' });
    const by = async (field: 'priority' | 'type' | 'status') =>
      (
        await list(`projectId=${projectId}&sortBy=${field}&sortDir=asc`)
      ).rows.map((r) => r[field]);
    expect([...new Set(await by('priority'))]).toEqual([
      'lowest',
      'low',
      'medium',
      'high',
      'urgent',
    ]);
    expect([...new Set(await by('type'))]).toEqual(['task', 'bug', 'epic']);
    expect([...new Set(await by('status'))]).toEqual([
      'todo',
      'in_progress',
      'done',
    ]);
  });

  it('shows every task once across pages sorted by a repeated value', async () => {
    const projectId = await project('PGS');
    const made: string[] = [];
    for (let i = 0; i < 12; i++) made.push(await newTask({ projectId }));
    const seen: string[] = [];
    for (let offset = 0; offset < 12; offset += 3)
      seen.push(
        ...(
          await list(
            `projectId=${projectId}&sortBy=priority&limit=3&offset=${offset}`,
          )
        ).rows.map((r) => r.id),
      );
    // All tie on priority, so only a fixed second key gives every page the same order.
    expect(seen).toEqual([...made].sort());
  });

  it('lists the backlog: open work in no sprint', async () => {
    const projectId = await project('BLG');
    const sprint = (
      await http('post', '/tasks/sprints')
        .send({
          projectId,
          name: 'S1',
          startDate: '2030-01-01',
          endDate: '2030-01-14',
        })
        .expect(201)
    ).body.id as string;
    await newTask({ projectId, sprintId: sprint });
    await newTask({ projectId, status: 'done' });
    const waiting = await newTask({ projectId });
    const found = await list(
      `projectId=${projectId}&backlog=true&q=${encodeURIComponent('is:open')}`,
    );
    expect(found.rows.map((r) => r.id)).toEqual([waiting]);
  });

  it('keeps board order however often cards are dropped in one gap', async () => {
    const projectId = await project('GAP');
    // The first card stands at 0, where halving never runs out, so the gap is made lower down.
    const first = await newTask({ projectId });
    const top = await newTask({ projectId });
    const a = await newTask({ projectId });
    const b = await newTask({ projectId });
    const order = async () =>
      (
        await list(
          `projectId=${projectId}&status=todo&sortBy=position&sortDir=asc`,
        )
      ).rows.map((r) => r.id);
    // Each drop goes right under the top card, halving the same gap.
    for (let i = 0; i < 70; i++)
      await http('put', `/tasks/${i % 2 ? a : b}/position`)
        .send({ status: 'todo', afterId: top, beforeId: i % 2 ? b : a })
        .expect(200);
    expect(await order()).toEqual([first, top, a, b]);
  });

  it('turns off the rules that name a removed status', async () => {
    const projectId = await project('RUL');
    const status = (
      await http('post', '/tasks/statuses')
        .send({ projectId, name: 'Review', category: 'in_progress' })
        .expect(201)
    ).body as { id: string; key: string };
    const rule = async (name: string, body: object) =>
      http('post', `/tasks/projects/${projectId}/rules`)
        .send({ name, trigger: 'created', conditions: {}, ...body })
        .expect(201);
    await rule('sets it', {
      actions: [{ type: 'set_status', status: status.key }],
    });
    await rule('waits for it', {
      trigger: 'status_changed',
      triggerStatus: status.key,
      actions: [{ type: 'add_label', label: 'x' }],
    });
    await rule('unrelated', { actions: [{ type: 'add_label', label: 'x' }] });
    const gone = await http('delete', `/tasks/statuses/${status.id}`).expect(
      200,
    );
    expect(gone.body.rulesOff).toBe(2);
    const rules = (
      await http('get', `/tasks/projects/${projectId}/rules`).expect(200)
    ).body as { name: string; enabled: boolean }[];
    expect(rules.filter((r) => r.enabled).map((r) => r.name)).toEqual([
      'unrelated',
    ]);
  });

  it('survives more creates at once than there are connections', async () => {
    const projectId = await project('MNY');
    // Each used to hold one connection while waiting for a second, so together they stopped the whole API.
    const made = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        http('post', '/tasks').send({ projectId, title: `T${i}` }),
      ),
    );
    expect(made.map((r) => r.status)).toEqual(Array(25).fill(201));
    const mine = await Promise.all(
      Array.from({ length: 25 }, () =>
        http('get', `/tasks?projectId=${projectId}&mine=true`),
      ),
    );
    expect(mine.every((r) => r.status === 200)).toBe(true);
  });

  it('survives more people opening a task than there are connections', async () => {
    const projectId = await project('CRWD');
    const { body } = await http('post', '/tasks')
      .send({ projectId, title: 'Popular' })
      .expect(201);
    const opened = await Promise.all(
      Array.from({ length: 25 }, () => http('get', `/tasks/${body.id}`)),
    );
    expect(opened.map((r) => r.status)).toEqual(Array(25).fill(200));
  });
});
