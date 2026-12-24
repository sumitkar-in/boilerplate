import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

type Row = { id: string; taskKey: string };

describe('Tasks (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let projectId: string;

  const http = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1/tasks${path}`)
      .set('Authorization', `Bearer ${token}`);

  const newTask = async (title: string, extra: object = {}): Promise<Row> =>
    (
      await http('post', '')
        .send({ projectId, title, ...extra })
        .expect(201)
    ).body as Row;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks', 'employees'] });
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = (login.body as { accessToken: string }).accessToken;
    const project = await http('post', '/projects')
      .send({ name: 'Web', code: 'WEB' })
      .expect(201);
    projectId = (project.body as Row).id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('rejects blank titles', async () => {
    await http('post', '').send({ projectId, title: '   ' }).expect(400);
  });

  it('never reuses a task key after a delete', async () => {
    const first = await newTask('one');
    const second = await newTask('two');
    await http('delete', `/${first.id}`).expect(200);
    const third = await newTask('three');
    expect(third.taskKey).not.toBe(second.taskKey);
    expect(third.taskKey).toBe('WEB-000003');
  });

  it('issues distinct keys to concurrent creates', async () => {
    const rows = await Promise.all(
      Array.from({ length: 8 }, (_, i) => newTask(`parallel ${i}`)),
    );
    expect(new Set(rows.map((r) => r.taskKey)).size).toBe(8);
  });

  it('keeps the primary assignee and the assignee list together', async () => {
    const a = '11111111-1111-4111-8111-111111111111';
    const b = '22222222-2222-4222-8222-222222222222';
    const row = await newTask('assign', { primaryAssigneeId: a });
    expect(row).toMatchObject({ assigneeIds: [a] });
    const swapped = await http('patch', `/${row.id}`)
      .send({ primaryAssigneeId: b })
      .expect(200);
    expect(swapped.body).toMatchObject({ assigneeIds: [b] });
    const cleared = await http('patch', `/${row.id}`)
      .send({ primaryAssigneeId: null })
      .expect(200);
    expect(cleared.body).toMatchObject({
      primaryAssigneeId: null,
      assigneeIds: [],
    });
  });

  it('validates custom field values', async () => {
    const field = await http('post', '/custom-fields')
      .send({ projectId, label: 'Env', type: 'select', options: ['prod'] })
      .expect(201);
    const key = (field.body as { fieldKey: string }).fieldKey;
    await http('post', '')
      .send({ projectId, title: 'x', customFields: { [key]: 'dev' } })
      .expect(400);
    await newTask('ok', { customFields: { [key]: 'prod' } });
    await http('delete', `/custom-fields/${(field.body as Row).id}`).expect(
      200,
    );
  });

  it('carries unfinished tasks over when a sprint closes', async () => {
    const sprint = async (name: string, status: string) =>
      (
        await http('post', '/sprints')
          .send({ projectId, name, status })
          .expect(201)
      ).body as Row;
    const current = await sprint('S1', 'active');
    const next = await sprint('S2', 'planned');
    await http('post', '/sprints')
      .send({ projectId, name: 'S3', status: 'active' })
      .expect(409);
    await http('post', '/sprints')
      .send({
        projectId,
        name: 'bad',
        startDate: '2026-02-02',
        endDate: '2026-02-01',
      })
      .expect(400);
    const open = await newTask('open', { sprintId: current.id });
    const done = await newTask('done', {
      sprintId: current.id,
      status: 'done',
    });
    const closed = await http('post', `/sprints/${current.id}/close`)
      .send({ carryOverSprintId: next.id })
      .expect(201);
    expect(closed.body).toMatchObject({ status: 'closed', carriedOver: 1 });
    expect((await http('get', `/${open.id}`)).body).toMatchObject({
      sprintId: next.id,
    });
    expect((await http('get', `/${done.id}`)).body).toMatchObject({
      sprintId: current.id,
    });
  });

  it('handles comments, links, parents, time logs and attachments', async () => {
    const a = await newTask('a');
    const b = await newTask('b');
    const comment = await http('post', `/${a.id}/comments`)
      .send({ body: 'hello' })
      .expect(201);
    await http('patch', `/${a.id}/comments/${(comment.body as Row).id}`)
      .send({ body: 'edited' })
      .expect(200);
    await http('post', `/${a.id}/links`)
      .send({ targetTaskId: b.id, type: 'blocks' })
      .expect(201);
    await http('post', `/${b.id}/links`)
      .send({ targetTaskId: a.id, type: 'blocks' })
      .expect(409);
    await http('patch', `/${a.id}`).send({ parentId: b.id }).expect(200);
    await http('patch', `/${b.id}`).send({ parentId: a.id }).expect(409);
    await http('post', `/${a.id}/time-logs`)
      .send({ minutes: 30, spentOn: '2026-01-05' })
      .expect(201);
    const file = await http('post', `/${a.id}/attachments`)
      .attach('file', Buffer.from('hi'), {
        filename: 'note.txt',
        contentType: 'text/plain',
      })
      .expect(201);
    expect(file.body).not.toHaveProperty('storageKey');
    await http('get', `/${a.id}/attachments/${(file.body as Row).id}`).expect(
      200,
    );
    await http('post', `/${a.id}/attachments`)
      .attach('file', Buffer.from('<x>'), {
        filename: 'x.html',
        contentType: 'text/html',
      })
      .expect(400);
    const detail = await http('get', `/by-key/${a.taskKey}`).expect(200);
    expect(detail.body).toMatchObject({
      comments: [{ body: 'edited' }],
      links: [{ direction: 'out' }],
      timeLogs: [{ minutes: 30 }],
    });
    // Removes the stored file as well, so the run leaves nothing behind.
    await http(
      'delete',
      `/${a.id}/attachments/${(file.body as Row).id}`,
    ).expect(200);
  });

  it('filters, reorders, bulk updates and stars', async () => {
    const x = await newTask('x', { status: 'review' });
    const y = await newTask('y', { status: 'review' });
    await http('put', `/${y.id}/position`)
      .send({ status: 'review', beforeId: x.id })
      .expect(200);
    const column = await http(
      'get',
      '?status=review&sortBy=position&sortDir=asc',
    ).expect(200);
    expect((column.body as { rows: Row[] }).rows.map((r) => r.id)).toEqual([
      y.id,
      x.id,
    ]);
    await http('patch', '/bulk')
      .send({ ids: [x.id, y.id], priority: 'high' })
      .expect(200);
    await http('get', '?mine=true&overdue=false').expect(200);
    await http('put', `/projects/${projectId}/star`).expect(200);
    const projects = (await http('get', '/projects')).body as Row[];
    expect(projects).toContainEqual(
      expect.objectContaining({ id: projectId, starred: true }),
    );
    await http('delete', `/projects/${projectId}`).expect(409);
    await http('post', '/bulk-delete')
      .send({ ids: [x.id, y.id] })
      .expect(201);
  });
});
