import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Exits (e2e)', () => {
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
  const employee = async () =>
    (
      await post('/employees', {
        name: `Person ${++n}`,
        phone: `+9198000000${10 + n}`,
        email: `person${n}@example.com`,
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['people', 'employees'] });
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

  it('takes a resignation through approval and clearance', async () => {
    const e = await employee();
    await post('/people/profiles', {
      employeeId: e,
      joiningDate: '2026-01-01',
    }).expect(201);
    const notice = {
      employeeId: e,
      kind: 'resignation',
      lastWorkingDay: '2027-03-31',
      reason: 'Moving city',
    };
    const exit = (await post('/people/exits', notice).expect(201)).body;
    expect(exit).toMatchObject({ status: 'pending', shortfallDays: 0 });
    // One open exit a person.
    await post('/people/exits', notice).expect(409);
    const approve = () =>
      post(`/people/exits/${exit.id}/approve`, {
        lastWorkingDay: '2027-03-15',
      });
    await approve().expect(200);
    await approve().expect(409);
    expect((await get(`/people/profiles/${e}`)).body.leavingDate).toBe(
      '2027-03-15',
    );
    const detail = (await get(`/people/exits/${exit.id}`).expect(200)).body;
    expect(detail.clearances).toHaveLength(5);
    await post(
      `/people/exits/${exit.id}/clearances/${detail.clearances[0].id}`,
      { note: 'Returned' },
    ).expect(200);
    await put(`/people/exits/${exit.id}/interview`, { notes: 'Fine' }).expect(
      200,
    );
    expect((await get('/people/exit-report').expect(200)).body).toEqual([
      { month: '2027-03', kind: 'resignation', exits: 1 },
    ]);
    expect((await get('/people/exits').expect(200)).body.total).toBe(1);
  });
});
