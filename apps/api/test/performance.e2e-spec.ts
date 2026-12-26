import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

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
});
