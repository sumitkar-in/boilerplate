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

describe('Accounting payment batches (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const login = async (email: string, password: string, of = tenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', of.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const group = async (name: string) =>
    (
      await get(`/accounting/groups?search=${encodeURIComponent(name)}`).expect(
        200,
      )
    ).body.rows.find((g: { name: string }) => g.name === name).id as string;
  const ledger = async (code: string, nature: string, groupName: string) =>
    (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: await group(groupName),
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  let checker: string;
  let bank: string;
  let expense: string;
  let supplier: string;
  const purchase = (amountMinor: string) => ({
    partyId: supplier,
    billNo: `V-${randomUUID().slice(0, 8)}`,
    date: '2026-06-02',
    currency: 'INR',
    counterpartyJurisdiction: 'MH',
    idempotencyKey: key(),
    items: [{ ledgerId: expense, amountMinor }],
  });

  const bill = async (amountMinor: string) =>
    (
      await post('/accounting/invoices/purchase', purchase(amountMinor)).expect(
        201,
      )
    ).body.bills[0];
  const raise = (lines: object[], token_ = token) =>
    post(
      '/accounting/payment-batches',
      { plannedDate: '2026-06-25', moneyLedgerId: bank, lines },
      token_,
    );
  const act = (id: string, verb: string, body: object = {}, token_ = token) =>
    post(`/accounting/payment-batches/${id}/${verb}`, body, token_);
  const owed = async (id: string) =>
    (await get(`/accounting/bills/${id}`).expect(200)).body.outstandingMinor;

  beforeAll(async () => {
    const email = `payer-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'admin',
      password: 'E2ePassw0rd!Aa1',
    }).expect(201);
    checker = await login(email, 'E2ePassw0rd!Aa1');
    bank = await ledger('BNK', 'asset', 'Cash');
    expense = await ledger('EXP-1', 'expense', 'Operating Expenses');
    supplier = (
      await post('/accounting/parties', {
        code: 'S-1',
        name: 'Supplier',
        kind: 'vendor',
      }).expect(201)
    ).body.id;
  });

  it('pays approved bills, leaving out what the bank refused', async () => {
    const one = await bill('1000');
    const two = await bill('500');
    const batch = (
      await raise([
        { billId: one.id, amountMinor: '1000' },
        { billId: two.id, amountMinor: '500' },
      ]).expect(201)
    ).body;
    // Already spoken for.
    await raise([{ billId: one.id, amountMinor: '1' }]).expect(409);
    await act(batch.id, 'file').expect(409);
    await act(batch.id, 'approve').expect(403);
    await act(batch.id, 'approve', {}, checker).expect(200);
    const file = (await act(batch.id, 'file').expect(200)).body;
    expect(file.content).toContain('beneficiary_code');
    expect(file.content.split('\r\n')).toHaveLength(3);
    expect(await owed(one.id)).toBe('1000');

    const { lines } = (
      await get(`/accounting/payment-batches/${batch.id}`).expect(200)
    ).body;
    const refused = lines.find((l: any) => l.billId === two.id);
    await act(batch.id, 'confirm', {
      paidOn: '2026-06-25',
      failedLineIds: [refused.id],
    }).expect(200);
    await act(batch.id, 'confirm', { paidOn: '2026-06-25' }).expect(409);
    await act(batch.id, 'cancel').expect(409);
    expect(await owed(one.id)).toBe('0');
    expect(await owed(two.id)).toBe('500');
    // The refused bill is free to be raised again, and cancelling frees it once more.
    const again = (
      await raise([{ billId: two.id, amountMinor: '500' }]).expect(201)
    ).body;
    await act(again.id, 'cancel').expect(200);
    await raise([{ billId: two.id, amountMinor: '500' }]).expect(201);
    await raise([{ billId: two.id, amountMinor: '600' }]).expect(409);
  });

  it('keeps a batch inside its own company', async () => {
    const mine = (
      await raise([
        { billId: (await bill('10')).id, amountMinor: '10' },
      ]).expect(201)
    ).body;
    const other = await provisionTestTenant({ features: ['accounting'] });
    try {
      const theirs = await login(other.ownerEmail, other.ownerPassword, other);
      const as = (method: 'get' | 'post', path: string) =>
        api()
          [method](`/api/v1/accounting/payment-batches${path}`)
          .set('x-tenant-id', other.slug)
          .set('Authorization', `Bearer ${theirs}`);
      await as('get', `/${mine.id}`).expect(404);
      await as('post', `/${mine.id}/approve`).expect(404);
      expect((await as('get', '').expect(200)).body.total).toBe(0);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
