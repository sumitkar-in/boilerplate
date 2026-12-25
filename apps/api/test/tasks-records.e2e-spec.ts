import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task estimates, history, audit, order and archived work (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let projectId: string;

  const server = () => request(app.getHttpServer());
  const http = (method: 'get' | 'post' | 'patch', path: string) =>
    server()[method](`/api/v1${path}`).set('Authorization', `Bearer ${token}`);
  const make = async (extra: object = {}) =>
    (
      await http('post', '/tasks')
        .send({ projectId, title: 'T', ...extra })
        .expect(201)
    ).body as { id: string; parentId: string | null };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token = (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Rec', code: 'REC' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps points and estimates beside the time logged, and says who changed what', async () => {
    const row = await make({ storyPoints: 5, estimateMinutes: 90 });
    await http('post', `/tasks/${row.id}/time-logs`)
      .send({ minutes: 30, spentOn: '2026-12-01' })
      .expect(201);
    await http('patch', `/tasks/${row.id}`)
      .send({ storyPoints: 8 })
      .expect(200);
    const detail = (await http('get', `/tasks/${row.id}`).expect(200)).body;
    expect(detail).toMatchObject({ storyPoints: 8, estimateMinutes: 90 });
    expect(detail.timeLogs).toMatchObject([{ minutes: 30 }]);
    expect(detail.activity[0]).toMatchObject({ action: 'created' });
    expect(detail.activity.length).toBeGreaterThan(1);
    expect(detail.activity[0].actorName).toBeTruthy();
  });

  it('records task writes in the company audit trail', async () => {
    await make();
    const trail = await http('get', '/audit-trail?limit=50').expect(200);
    expect(
      trail.body.rows.some((r: { entity: string }) => r.entity === 'tasks'),
    ).toBe(true);
  });

  it('keeps a checklist in order when it is copied and ticked', async () => {
    const row = await make();
    const ids: string[] = [];
    for (const title of ['one', 'two', 'three'])
      ids.push(
        (
          await http('post', `/tasks/${row.id}/checklist`)
            .send({ title })
            .expect(201)
        ).body.id,
      );
    const copy = (await http('post', `/tasks/${row.id}/clone`).expect(201))
      .body;
    const items = (await http('get', `/tasks/${copy.id}`).expect(200)).body
      .checklist as Array<{ id: string; title: string }>;
    await http('patch', `/tasks/${copy.id}/checklist/${items[1].id}`)
      .send({ done: true })
      .expect(200);
    const after = (await http('get', `/tasks/${copy.id}`).expect(200)).body;
    expect(after.checklist.map((i: { title: string }) => i.title)).toEqual([
      'one',
      'two',
      'three',
    ]);
  });

  it('frees the children of a task that moves away', async () => {
    const parent = await make();
    const child = await make({ parentId: parent.id });
    const target = (
      await http('post', '/tasks/projects')
        .send({ name: 'Away', code: 'AWY' })
        .expect(201)
    ).body.id;
    await http('patch', `/tasks/${parent.id}`)
      .send({ projectId: target })
      .expect(200);
    expect(
      (await http('get', `/tasks/${child.id}`).expect(200)).body.parentId,
    ).toBeNull();
  });

  it('leaves archived work out of a sprint', async () => {
    const sprint = (
      await http('post', '/tasks/sprints')
        .send({
          projectId,
          name: 'S',
          startDate: '2026-12-01',
          endDate: '2026-12-07',
        })
        .expect(201)
    ).body.id;
    await make({ sprintId: sprint, storyPoints: 3 });
    const gone = await make({ sprintId: sprint, storyPoints: 8 });
    await http('post', `/tasks/${gone.id}/archive`).expect(201);
    const chart = await http('get', `/tasks/sprints/${sprint}/burndown`).expect(
      200,
    );
    expect(JSON.stringify(chart.body)).toContain('"remaining":3');
    expect(JSON.stringify(chart.body)).not.toContain('"remaining":11');
    const closed = await http('post', `/tasks/sprints/${sprint}/close`)
      .send({})
      .expect(201);
    expect(closed.body.carriedOver).toBe(1);
  });
});
