import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Tax country and jurisdiction lists (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('lists the countries and the states of India, with the West Bengal names', async () => {
    const countries = (await get('/accounting/tax/countries').expect(200)).body;
    expect(countries).toEqual([{ code: 'IN', name: 'India', verified: false }]);
    const list = (
      await get('/accounting/tax/jurisdictions?country=in').expect(200)
    ).body;
    expect(list.country).toBe('IN');
    expect(list.verified).toBe(false);
    expect(list.regions).toHaveLength(38);
    const wb = list.regions.find((r: { code: string }) => r.code === '19');
    expect(wb).toEqual({
      code: '19',
      name: 'West Bengal',
      abbreviation: 'WB',
      aliases: ['Paschimbanga', 'PBG'],
    });
    await get('/accounting/tax/jurisdictions?country=ZZ').expect(404);
  });

  it('keeps free-text codes while no country is chosen, then checks against the list', async () => {
    await put('/accounting/tax/settings', { jurisdictionCode: 'ZZ' }).expect(
      200,
    );
    // A saved code that is not on the list stops the country from being chosen.
    await put('/accounting/tax/settings', { country: 'IN' }).expect(400);
    await put('/accounting/tax/settings', { country: 'XX' }).expect(400);
    const ok = (
      await put('/accounting/tax/settings', {
        country: 'IN',
        jurisdictionCode: '19',
      }).expect(200)
    ).body;
    expect(ok).toMatchObject({ country: 'IN', jurisdictionCode: '19' });
    await put('/accounting/tax/settings', { jurisdictionCode: '25' }).expect(
      400,
    );
    expect(
      (await get('/accounting/tax/settings').expect(200)).body.country,
    ).toBe('IN');
  });

  it('checks a party tax profile against the list once a country is chosen', async () => {
    const party = (
      await post('/accounting/parties', {
        code: 'C-1',
        name: 'Customer',
        kind: 'customer',
      }).expect(201)
    ).body;
    await put(`/accounting/parties/${party.id}/tax-profile`, {
      jurisdictionCode: 'ZZ',
    }).expect(400);
    await put(`/accounting/parties/${party.id}/tax-profile`, {
      jurisdictionCode: '29',
    }).expect(200);
  });

  it('lets a member read the lists but not change the settings', async () => {
    await post('/auth/users', {
      email: 'member-juris@example.test',
      role: 'member',
      password: 'Member-pass-1!',
    }).expect(201);
    const login = await api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: 'member-juris@example.test', password: 'Member-pass-1!' })
      .expect(201);
    const m = (r: request.Test) =>
      r.set('Authorization', `Bearer ${login.body.accessToken}`);
    await m(
      api().get('/api/v1/accounting/tax/jurisdictions?country=IN'),
    ).expect(200);
    await m(api().put('/api/v1/accounting/tax/settings'))
      .send({ jurisdictionCode: '07' })
      .expect(403);
  });
});
