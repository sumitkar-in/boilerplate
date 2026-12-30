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
import { drainEvents } from './utils/drain-events';

describe('Approval of invoices and reversals (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let maker: string;
  let checker: string;
  let income: string;
  let expense: string;
  let customer: string;
  let vendor: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = maker) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = maker) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const ledger = async (code: string, nature: string, group: string) => {
    const groups = (
      await get(
        `/accounting/groups?search=${encodeURIComponent(group)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: groups.find((g) => g.name === group)!.id,
      }).expect(201)
    ).body.id as string;
  };
  const party = async (code: string, kind: string) =>
    (await post('/accounting/parties', { code, name: code, kind }).expect(201))
      .body.id as string;
  const count = async () =>
    (await get('/accounting/vouchers?limit=1').expect(200)).body
      .total as number;
  const sale = () => ({
    partyId: customer,
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    items: [{ ledgerId: income, amountMinor: '5000' }],
  });
  /** Approves a waiting draft as the second person and returns it as it then stands. */
  const approve = async (draftId: string) => {
    const at = `/accounting/voucher-drafts/${draftId}`;
    const { approvalRequestId } = (await get(at).expect(200)).body;
    await post(
      `/approvals/requests/${approvalRequestId}/approve`,
      { note: 'checked' },
      checker,
    ).expect((r) => expect(r.status).toBeLessThan(300));
    await drainEvents(app, tenant);
    await drainEvents(app, tenant);
    return (await get(at).expect(200)).body;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    maker = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `checker-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'admin',
      password: 'E2ePassw0rd!Aa1',
    }).expect(201);
    checker = await login(email, 'E2ePassw0rd!Aa1');
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    income = await ledger('INC-A', 'income', 'Sales');
    expense = await ledger('EXP-A', 'expense', 'Operating Expenses');
    customer = await party('CUST-A', 'customer');
    vendor = await party('VEND-A', 'vendor');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('holds invoices and expenses to the backdating limit', async () => {
    const purchase = {
      ...sale(),
      partyId: vendor,
      billNo: 'OLD-1',
      items: [{ ledgerId: expense, amountMinor: '100' }],
    };
    await put('/accounting/settings/backdating', { days: 1 }).expect(200);
    await post('/accounting/invoices/sales', sale()).expect(400);
    await post('/accounting/invoices/purchase', purchase).expect(400);
    await post('/accounting/expenses', purchase).expect(400);
    await post('/accounting/invoices/sales-return', sale()).expect(400);
    await put('/accounting/settings/backdating', { days: null }).expect(200);
  });

  it('posts at once while approval is off, then waits for a second person', async () => {
    const direct = (
      await post('/accounting/invoices/sales', sale()).expect(201)
    ).body;
    expect(direct.number).toMatch(/^SI/);
    await put('/accounting/settings/draft-approval', {
      kinds: ['sales', 'purchase', 'reversal'],
    }).expect(200);

    const before = await count();
    const body = sale();
    const waiting = (await post('/accounting/invoices/sales', body).expect(201))
      .body;
    expect(waiting).toMatchObject({
      awaitingApproval: true,
      kind: 'sales',
      status: 'submitted',
      totalMinor: '5000',
    });
    // The same request again is the same draft, and nothing is in the books yet.
    expect(
      (await post('/accounting/invoices/sales', body).expect(201)).body.id,
    ).toBe(waiting.id);
    expect(await count()).toBe(before);

    const done = await approve(waiting.id);
    expect(done).toMatchObject({ status: 'posted' });
    expect(done.voucherId).toBeTruthy();
    expect(await count()).toBe(before + 1);
  });

  it('keeps the vendor number and dates of a purchase that waited', async () => {
    const waiting = (
      await post('/accounting/invoices/purchase', {
        partyId: vendor,
        billNo: 'W-1',
        date: '2026-06-20',
        billDate: '2026-06-02',
        dueDate: '2026-07-02',
        currency: 'INR',
        idempotencyKey: key(),
        items: [{ ledgerId: expense, amountMinor: '7000' }],
      }).expect(201)
    ).body;
    const done = await approve(waiting.id);
    const bills = (await get(`/accounting/bills?partyId=${vendor}`).expect(200))
      .body.rows;
    expect(
      bills.find((b: { voucherId: string }) => b.voucherId === done.voucherId),
    ).toMatchObject({
      billNo: 'W-1',
      documentDate: '2026-06-02',
      dueDate: '2026-07-02',
    });
  });

  it('refuses at once what could never post', async () => {
    await post('/accounting/invoices/sales', {
      ...sale(),
      partyId: vendor,
    }).expect(400);
  });

  it('reverses a voucher only after approval, and once', async () => {
    const waiting = (await post('/accounting/invoices/sales', sale())).body;
    const { voucherId } = await approve(waiting.id);
    const ask = () =>
      post(`/accounting/vouchers/${voucherId}/reverse`, {
        idempotencyKey: key(),
      });
    const reversal = (await ask().expect(201)).body;
    expect(reversal).toMatchObject({
      awaitingApproval: true,
      kind: 'reversal',
    });
    const done = await approve(reversal.id);
    const made = (
      await get(`/accounting/vouchers/${done.voucherId}`).expect(200)
    ).body;
    expect(made.reversalOfId).toBe(voucherId);
    await ask().expect(409);
    await post(`/accounting/vouchers/${randomUUID()}/reverse`, {
      idempotencyKey: key(),
    }).expect(404);
  });
});
