import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting bank accounts (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const patch = (url: string, body: object) =>
    api()
      .patch(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const del = (url: string) =>
    api().delete(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const account = (code: string, extra: object = {}) => ({
    code,
    name: `${code} current`,
    accountType: 'current',
    bankName: 'HDFC Bank',
    ifsc: 'HDFC0001234',
    accountLast4: '6789',
    ...extra,
  });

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
    await post('/accounting/voucher-types/seed-default').expect(201);
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('creates an account with its own ledger and never takes a full number', async () => {
    await post(
      '/accounting/bank-accounts',
      account('BAD', { accountLast4: '50100123456789' }),
    ).expect(400);
    const made = (
      await post('/accounting/bank-accounts', account('HDFC')).expect(201)
    ).body;
    expect(made).toMatchObject({ accountLast4: '6789', currency: 'INR' });
    const ledger = (await get(`/accounting/ledgers/${made.ledgerId}`)).body;
    expect(ledger).toMatchObject({ code: 'B-HDFC', nature: 'asset' });
    await post('/accounting/bank-accounts', account('hdfc')).expect(409);
  });

  it('posts one opening balance and then cannot be deleted', async () => {
    const made = (
      await post('/accounting/bank-accounts', account('ICICI')).expect(201)
    ).body;
    const opening = {
      date: '2026-04-01',
      side: 'debit',
      amountMinor: '5000',
      idempotencyKey: randomUUID(),
    };
    const url = `/accounting/bank-accounts/${made.id}/opening`;
    await post(url, opening).expect(201);
    await post(url, opening).expect(201);
    await post(url, { ...opening, idempotencyKey: randomUUID() }).expect(409);
    await del(`/accounting/bank-accounts/${made.id}`).expect(409);
  });

  it('lets only an allowed branch post to the account', async () => {
    const branch = async (code: string) =>
      (await post('/org/branches', { code, name: code }).expect(201)).body
        .id as string;
    const pune = await branch('PUNE');
    const delhi = await branch('DELHI');
    const made = (
      await post(
        '/accounting/bank-accounts',
        account('AXIS', { branchIds: [pune] }),
      ).expect(201)
    ).body;
    const url = `/accounting/bank-accounts/${made.id}/opening`;
    const opening = {
      date: '2026-04-01',
      side: 'debit',
      amountMinor: '10',
      idempotencyKey: randomUUID(),
    };
    await post(url, { ...opening, branchId: delhi }).expect(400);
    await post(url, opening).expect(400);
    await post(url, { ...opening, branchId: pune }).expect(201);
    await patch(`/accounting/bank-accounts/${made.id}`, {
      branchIds: [],
    }).expect(200);
  });

  it('deletes an unused account with its ledger', async () => {
    const made = (
      await post('/accounting/bank-accounts', account('SPARE')).expect(201)
    ).body;
    await del(`/accounting/bank-accounts/${made.id}`).expect(200);
    await get(`/accounting/ledgers/${made.ledgerId}`).expect(404);
  });
});
