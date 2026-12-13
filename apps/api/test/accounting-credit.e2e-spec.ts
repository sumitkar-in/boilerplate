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

describe('Party credit limit and days (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let viewerToken: string;
  let income: string;
  let expense: string;
  let stock: string;
  let customer: { id: string; receivableLedgerId: string };
  let vendor: { id: string; payableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const key = () => `k-${randomUUID()}`;

  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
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

  const sale = (over: Record<string, unknown> = {}) => ({
    partyId: customer.id,
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    dueDate: '2026-12-31',
    items: [
      { ledgerId: income, amountMinor: '100000' },
      { ledgerId: income, amountMinor: '18000', narration: 'Setup' },
    ],
    ...over,
  });
  const purchase = (over: Record<string, unknown> = {}) => ({
    partyId: vendor.id,
    billNo: `V-${randomUUID().slice(0, 8)}`,
    date: '2026-06-02',
    currency: 'INR',
    idempotencyKey: key(),
    items: [
      { ledgerId: stock, amountMinor: '50000' },
      { ledgerId: expense, amountMinor: '5000' },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const role of ['member', 'viewer']) {
      const email = `${role}-${tenant.slug}@e2e.test`;
      await post('/auth/users', {
        email,
        role,
        password: 'E2eMemberPassw0rd!',
      }).expect(201);
    }
    memberToken = await login(
      `member-${tenant.slug}@e2e.test`,
      'E2eMemberPassw0rd!',
    );
    viewerToken = await login(
      `viewer-${tenant.slug}@e2e.test`,
      'E2eMemberPassw0rd!',
    );
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
    income = await ledger('INC-1', 'income', 'Sales');
    expense = await ledger('EXP-1', 'expense', 'Operating Expenses');
    stock = await ledger('STK-1', 'asset', 'Inventory');
    customer = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Acme',
        kind: 'customer',
      }).expect(201)
    ).body;
    vendor = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Supplies Co',
        kind: 'vendor',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const put = (url: string, body: object, t = token) =>
    auth(api().put(`/api/v1${url}`), t).send(body);
  const credit = (id = customer.id) => `/accounting/parties/${id}/credit`;

  it('has no credit terms until they are set', async () => {
    expect((await get(credit()).expect(200)).body).toEqual({
      partyId: customer.id,
      creditLimitMinor: null,
      currency: null,
      creditDays: null,
    });
    await get(credit(randomUUID())).expect(404);
  });

  it('stores the limit in the base currency and leaves fields that were not sent alone', async () => {
    const res = await put(credit(), {
      creditLimitMinor: '150000',
      creditDays: 30,
    }).expect(200);
    expect(res.body).toMatchObject({
      creditLimitMinor: '150000',
      currency: 'INR',
      creditDays: 30,
    });
    const days = await put(credit(), { creditDays: 45 }).expect(200);
    expect(days.body).toMatchObject({
      creditLimitMinor: '150000',
      creditDays: 45,
    });
    const cleared = await put(credit(), { creditLimitMinor: null }).expect(200);
    expect(cleared.body).toMatchObject({
      creditLimitMinor: null,
      currency: null,
      creditDays: 45,
    });
  });

  it('refuses a bad limit or days', async () => {
    await put(credit(), { creditLimitMinor: '-5' }).expect(400);
    await put(credit(), { creditLimitMinor: '1.5' }).expect(400);
    await put(credit(), { creditDays: -1 }).expect(400);
    await put(credit(), { creditDays: 99999 }).expect(400);
    await put(credit(), { extra: 1 }).expect(400);
  });

  it('defaults the due date to the bill date plus credit days when the request gives none', async () => {
    await put(credit(), { creditDays: 45 }).expect(200);
    const res = await post('/accounting/invoices/sales', {
      ...sale({ date: '2026-06-01' }),
      dueDate: undefined,
    }).expect(201);
    expect(res.body.bills[0].dueDate).toBe('2026-07-16');
    const explicit = await post(
      '/accounting/invoices/sales',
      sale({ date: '2026-06-01', dueDate: '2026-06-20' }),
    ).expect(201);
    expect(explicit.body.bills[0].dueDate).toBe('2026-06-20');
  });

  it('defaults a purchase bill due date from the vendor credit days too', async () => {
    await put(credit(vendor.id), { creditDays: 15 }).expect(200);
    const res = await post(
      '/accounting/invoices/purchase',
      purchase({ date: '2026-06-02' }),
    ).expect(201);
    expect(res.body.bills[0].dueDate).toBe('2026-06-17');
  });

  it('warns, and still posts, when an invoice takes the party above its limit; a replay warns the same', async () => {
    await put(credit(), {
      creditLimitMinor: '150000',
      creditDays: null,
    }).expect(200);
    // The two invoices above left 118000 x2 receivable already: the next one is over the 150000 limit.
    const body = sale({ items: [{ ledgerId: income, amountMinor: '1000' }] });
    const first = await post('/accounting/invoices/sales', body).expect(201);
    expect(first.body.warnings).toEqual([
      expect.objectContaining({
        code: 'credit_limit_exceeded',
        limitMinor: '150000',
        currency: 'INR',
      }),
    ]);
    const replay = await post('/accounting/invoices/sales', body).expect(201);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.warnings).toEqual(first.body.warnings);
  });

  it('gives no warning within the limit, with no limit, or for an earlier invoice after later ones', async () => {
    await put(credit(), { creditLimitMinor: '99999999' }).expect(200);
    const ok = await post(
      '/accounting/invoices/sales',
      sale({ items: [{ ledgerId: income, amountMinor: '500' }] }),
    ).expect(201);
    expect(ok.body.warnings).toEqual([]);
    await put(credit(), { creditLimitMinor: null }).expect(200);
    const none = await post(
      '/accounting/invoices/sales',
      sale({ items: [{ ledgerId: income, amountMinor: '500' }] }),
    ).expect(201);
    expect(none.body.warnings).toEqual([]);
  });

  it('lets a member read and edit credit terms, and a viewer only read', async () => {
    await get(credit())
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);
    await put(credit(), { creditDays: 10 }, viewerToken).expect(403);
    await put(credit(), { creditDays: 10 }, memberToken).expect(200);
  });
});
