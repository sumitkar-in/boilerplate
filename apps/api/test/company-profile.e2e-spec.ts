import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Company profile (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let member: string;
  const api = () => request(app.getHttpServer());
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const get = (t = owner) =>
    api().get('/api/v1/org/company').set('Authorization', `Bearer ${t}`);
  const put = (body: object, t = owner) =>
    api()
      .put('/api/v1/org/company')
      .set('Authorization', `Bearer ${t}`)
      .send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: [] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    await api()
      .post('/api/v1/auth/users')
      .set('Authorization', `Bearer ${owner}`)
      .send({ email, role: 'member', password: 'E2eUserPassw0rd!' })
      .expect(201);
    member = await login(email, 'E2eUserPassw0rd!');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('starts with defaults', async () => {
    const p = (await get().expect(200)).body;
    expect(p.isActive).toBe(true);
    expect(p.gstRegistered).toBe(false);
    expect(p.booksType).toBe('accounts_with_inventory');
  });

  it('saves the profile, upper-casing the numbers', async () => {
    const saved = (
      await put({
        companyCode: 'acme',
        companyType: 'private_limited',
        booksType: 'accounts_only',
        formationDate: '2020-04-01',
        branchAccounting: true,
        address: '1 MG Road',
        city: 'Bengaluru',
        gstStateCode: '29',
        pinCode: '560001',
        phone: '+91 80 1234 5678',
        email: 'Accounts@Acme.test',
        panNumber: 'abcde1234f',
        cinApplicable: true,
        cinNumber: 'u12345ka2020ptc123456',
        tdsApplicable: true,
        tdsNumber: 'blra12345b',
        udyamRegistered: true,
        udyamNumber: 'udyam-ka-01-0000001',
        gstRegistered: true,
        gstNumber: '29abcde1234f1zw',
        gstRegistrationDate: '2021-07-01',
      }).expect(200)
    ).body;
    expect(saved.companyCode).toBe('ACME');
    expect(saved.panNumber).toBe('ABCDE1234F');
    expect(saved.gstNumber).toBe('29ABCDE1234F1ZW');
    expect(saved.email).toBe('accounts@acme.test');
    expect((await get().expect(200)).body.city).toBe('Bengaluru');
  });

  it('refuses numbers that do not agree', async () => {
    const ok = {
      gstRegistered: true,
      gstNumber: '29ABCDE1234F1ZW',
      gstRegistrationDate: '2021-07-01',
      panNumber: 'ABCDE1234F',
      gstStateCode: '29',
    };
    await put({ ...ok, gstStateCode: '27' }).expect(400);
    await put({ ...ok, panNumber: 'ZZZZZ9999Z' }).expect(400);
    await put({ gstRegistered: false, gstNumber: '29ABCDE1234F1ZW' }).expect(
      400,
    );
    await put({ tdsApplicable: true }).expect(400);
    await put({ pinCode: '12' }).expect(400);
    await put({ formationDate: '2999-01-01' }).expect(400);
    await put({ udyamNumber: 'X' }).expect(400);
  });

  it('lets a member read but not change it', async () => {
    await get(member).expect(200);
    await put({}, member).expect(403);
  });
});
