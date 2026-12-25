import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Visitor management (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;

  const post = (path: string, body: object = {}) =>
    request(app.getHttpServer())
      .post(`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const get = (path: string) =>
    request(app.getHttpServer())
      .get(`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['visitors', 'departments', 'employees'],
    });
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses server-owned fields from the client', async () => {
    await post('/visitors', {
      name: 'Forger',
      phone: '+15550000000',
      badgeNumber: 'FAKE',
    }).expect(400);
  });

  it('pre-registers, checks in and checks out a visitor', async () => {
    const created = await post('/visitors', {
      name: 'Expected Guest',
      phone: '+15550000001',
      hostName: 'Front Desk',
      expectedAt: new Date(Date.now() + 3600000).toISOString(),
    }).expect(201);
    expect(created.body).toMatchObject({
      status: 'expected',
      badgeNumber: null,
      entryTime: null,
    });
    const id = created.body.id as string;

    await post(`/visitors/${id}/check-out`).expect(409);
    const inside = await post(`/visitors/${id}/check-in`).expect(200);
    expect(inside.body.status).toBe('checked_in');
    expect(inside.body.badgeNumber).toBeTruthy();
    expect(inside.body.entryTime).toBeTruthy();
    await post(`/visitors/${id}/check-in`).expect(409);
    await post(`/visitors/${id}/cancel`).expect(409);

    const left = await post(`/visitors/${id}/check-out`).expect(200);
    expect(left.body.status).toBe('checked_out');
    expect(left.body.exitTime).toBeTruthy();
    await request(app.getHttpServer())
      .patch(`/api/v1/visitors/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Rewritten' })
      .expect(409);
  });

  it('checks a walk-in straight in, with an employee as host', async () => {
    const host = await post('/employees', {
      name: 'Host Person',
      email: `host-${tenant.slug}@e2e.test`,
      phone: '+15550000002',
    }).expect(201);

    const first = await post('/visitors', {
      name: 'Walk In',
      phone: '+15550000003',
      hostEmployeeId: host.body.id,
    }).expect(201);
    const second = await post('/visitors', {
      name: 'Walk In Two',
      phone: '+15550000004',
    }).expect(201);

    expect(first.body).toMatchObject({
      status: 'checked_in',
      hostName: 'Host Person',
    });
    expect(second.body.badgeNumber).not.toBe(first.body.badgeNumber);
  });

  it('cancels, counts, searches and filters', async () => {
    const created = await post('/visitors', {
      name: 'No Show',
      phone: '+15550000005',
      company: 'Acme Widgets',
      expectedAt: new Date().toISOString(),
    }).expect(201);
    await post(`/visitors/${created.body.id}/cancel`).expect(200);

    const summary = await get(
      `/visitors/summary?since=${new Date(Date.now() - 86400000).toISOString()}`,
    ).expect(200);
    expect(summary.body).toEqual({ expected: 0, inside: 2, checkedOut: 1 });

    const found = await get('/visitors?search=widgets&sortBy=name').expect(200);
    expect(found.body.total).toBe(1);

    const filters = encodeURIComponent(
      JSON.stringify([
        { field: 'status', operator: 'equals', value: 'checked_in' },
      ]),
    );
    const onSite = await get(`/visitors?filters=${filters}`).expect(200);
    expect(onSite.body.total).toBe(2);
  });
});
