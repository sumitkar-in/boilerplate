import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { drainEvents } from './utils/drain-events';

describe('Performance (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let n = 0;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  /** An employee with their own member login, linked to them. */
  const person = async (name: string, managerId?: string) => {
    const email = `${name}-${tenant.slug}@e2e.test`;
    const password = 'E2eMemberPassw0rd!';
    await post('/auth/users', { email, role: 'member', password }).expect(201);
    const session = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    const id = (
      await post('/employees', {
        name,
        phone: `+9198000001${10 + ++n}`,
        email,
        managerId,
      }).expect(201)
    ).body.id as string;
    const userId = (
      JSON.parse(
        Buffer.from(session.split('.')[1], 'base64url').toString(),
      ) as {
        sub: string;
      }
    ).sub;
    await put(`/people/profiles/${id}/user-link`, { userId }).expect(200);
    const as = (r: request.Test) => r.set('Authorization', `Bearer ${session}`);
    return {
      id,
      get: (url: string) => as(api().get(`/api/v1${url}`)),
      post: (url: string, data: object) =>
        as(api().post(`/api/v1${url}`)).send(data),
      put: (url: string, data: object) =>
        as(api().put(`/api/v1${url}`)).send(data),
    };
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['people', 'employees', 'performance'],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps each person to their own goals and their reports', async () => {
    const boss = await person('boss');
    const worker = await person('worker', boss.id);
    const other = await person('other');

    const set = (
      await boss
        .post('/performance/me/team-goals', {
          employeeId: worker.id,
          title: 'Close tickets',
          kind: 'kpi',
          targetValue: 40,
        })
        .expect(201)
    ).body;
    await other
      .post('/performance/me/team-goals', {
        employeeId: worker.id,
        title: 'Not mine to set',
      })
      .expect(403);
    await other.get(`/performance/me/goals/${set.id}/progress`).expect(403);
    expect((await other.get('/performance/me/team-goals')).body).toEqual([]);
    await worker.get('/performance/goals').expect(403);

    // Set by the manager: the worker records progress but cannot move the target.
    await worker
      .put(`/performance/me/goals/${set.id}`, { targetValue: 1 })
      .expect(403);
    await worker
      .post(`/performance/me/goals/${set.id}/progress`, { value: 10 })
      .expect(201);
    expect(
      (await worker.get('/performance/me/goals').expect(200)).body[0],
    ).toMatchObject({ currentValue: 10, progress: 25 });
    await boss
      .put(`/performance/me/goals/${set.id}`, { status: 'achieved' })
      .expect(200);
    await worker
      .post(`/performance/me/goals/${set.id}/progress`, { value: 40 })
      .expect(400);
    expect((await get('/performance/goals').expect(200)).body.total).toBe(1);
  });

  it('takes a review from self-assessment to release without leaking it', async () => {
    const lead = await person('lead');
    const dev = await person('dev', lead.id);
    const mate = await person('mate');
    for (const p of [lead, dev, mate])
      await post('/people/profiles', {
        employeeId: p.id,
        joiningDate: '2026-01-01',
      }).expect(201);

    const cycle = (
      await post('/performance/cycles', {
        name: 'FY26 H1',
        cadence: 'half_yearly',
        periodFrom: '2026-04-01',
        periodTo: '2026-09-30',
      }).expect(201)
    ).body;
    expect(cycle.enrolled).toBe(3);
    expect(
      (await post(`/performance/cycles/${cycle.id}/enrol`).expect(200)).body,
    ).toEqual({ enrolled: 0 });

    const reviewId = (await dev.get('/performance/me/reviews').expect(200)).body
      .own[0].id;
    const base = `/performance/me/reviews/${reviewId}`;
    await mate.get(base).expect(403);
    await dev
      .post(`${base}/reviewers`, { employeeId: mate.id, kind: 'peer' })
      .expect(403);
    await lead
      .post(`${base}/reviewers`, { employeeId: mate.id, kind: 'peer' })
      .expect(201);
    await dev.post(`${base}/submit`, {}).expect(403);
    await lead.post(`${base}/submit`, {}).expect(409);

    const write = async (who: typeof dev, score: number, comment: string) => {
      const task = (await who.get('/performance/me/reviews')).body.toWrite.find(
        (a: { reviewId: string }) => a.reviewId === reviewId,
      );
      const ratings = task.competencies.map((c: { id: string }) => ({
        competencyId: c.id,
        score,
      }));
      const url = `/performance/me/assessments/${task.id}`;
      await who.put(url, { ratings: [], submit: true }).expect(400);
      await who.put(url, { ratings, comment, submit: true }).expect(200);
      await who.put(url, { ratings, submit: true }).expect(409);
      return url;
    };
    const devUrl = await write(dev, 3, 'I shipped it');
    await lead.put(devUrl, { ratings: [] }).expect(403);
    await write(lead, 4, 'Strong half');
    await write(mate, 5, 'Helpful');

    const before = (await dev.get(base).expect(200)).body;
    expect(before.finalScore).toBeNull();
    expect(before.feedback).toBeNull();
    expect(before.assessments.map((a: { kind: string }) => a.kind)).toEqual([
      'self',
    ]);

    await lead.post(`${base}/submit`, {}).expect(200);
    const pending = (
      await get('/approvals/inbox?subject=performance.review').expect(200)
    ).body;
    const request = (pending.rows ?? pending)[0];
    await post(`/approvals/requests/${request.id}/approve`).expect(200);
    await drainEvents(app, tenant);
    expect(
      (await post(`/performance/cycles/${cycle.id}/release`).expect(200)).body,
    ).toEqual({ released: 1 });

    const after = (await dev.get(base).expect(200)).body;
    expect(after.finalScore).toBe(4);
    expect(after.feedback).toEqual({
      responses: 1,
      score: 5,
      comments: ['Helpful'],
    });
    expect(JSON.stringify(after)).not.toContain(mate.id);
  });
});
