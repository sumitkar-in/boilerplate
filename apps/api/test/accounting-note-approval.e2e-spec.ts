import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { drainEvents } from './utils/drain-events';

describe('Accounting note approval and write-offs (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let tenantDb: TenantDbService;
  let token: string;
  let income: string;
  let codeId: Record<string, string>;
  let customerIn: { id: string; receivableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const raw = async (q: ReturnType<typeof sql>) => {
    try {
      return await tenantDb.withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (db) => db.execute(q),
      );
    } catch (e) {
      const cause = (e as { cause?: Error }).cause;
      if (cause) throw cause;
      throw e;
    }
  };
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
  const sale = (over: Record<string, unknown> = {}) => ({
    partyId: customerIn.id,
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    dueDate: '2026-12-31',
    items: [
      { ledgerId: income, amountMinor: '100000', taxCodeId: codeId['TAX-18'] },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/accounting/tax/presets/install').expect(201);
    codeId = Object.fromEntries(
      (await get('/accounting/tax-codes?limit=50').expect(200)).body.rows.map(
        (c: { code: string; id: string }) => [c.code, c.id],
      ),
    );
    income = await ledger('INC-1', 'income', 'Sales');
    customerIn = (
      await post('/accounting/parties', {
        code: 'C-IN',
        name: 'Local',
        kind: 'customer',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  let checker: string;
  let badDebt: string;
  let cash: string;
  const decide = async (draftId: string, token_ = checker) => {
    const draft = (await get(`/accounting/voucher-drafts/${draftId}`)).body;
    return post(
      `/approvals/requests/${draft.approvalRequestId}/approve`,
      { note: 'checked' },
      token_,
    );
  };
  const approve = async (draftId: string) => {
    expect((await decide(draftId)).status).toBeLessThan(300);
    await drainEvents(app, tenant);
    await drainEvents(app, tenant);
    return (await get(`/accounting/voucher-drafts/${draftId}`)).body;
  };
  const raise = async (amountMinor: string) =>
    (
      await post(
        '/accounting/invoices/sales',
        sale({ items: [{ ledgerId: income, amountMinor }] }),
      ).expect(201)
    ).body;

  beforeAll(async () => {
    const email = `checker-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'admin',
      password: 'E2ePassw0rd!Aa1',
    }).expect(201);
    checker = await login(email, 'E2ePassw0rd!Aa1');
    badDebt = await ledger('BAD', 'expense', 'Operating Expenses');
    cash = await ledger('TILL', 'asset', 'Cash');
  });

  it('writes off a bill only when a second person agrees', async () => {
    const invoice = await raise('1000');
    const bill = invoice.bills[0].id;
    const writeOff = (amountMinor: string) =>
      post(`/accounting/bills/${bill}/write-off`, {
        date: '2026-06-20',
        amountMinor,
        expenseLedgerId: badDebt,
        idempotencyKey: key(),
      });
    await writeOff('1001').expect(409);
    const draft = (await writeOff('400').expect(201)).body;
    expect(draft).toMatchObject({ status: 'submitted', kind: 'write_off' });
    expect((await decide(draft.id, token)).status).toBe(403);
    const done = await approve(draft.id);
    expect(done.status).toBe('posted');
    expect(
      (await get(`/accounting/bills/${bill}`).expect(200)).body,
    ).toMatchObject({ outstandingMinor: '600' });
  });

  it('holds a note for approval once its kind asks for it, and closes the direct routes', async () => {
    const invoice = await raise('1000');
    const note = {
      originalVoucherId: invoice.id,
      date: '2026-06-20',
      reason: 'discount',
      idempotencyKey: key(),
      items: [{ itemNo: 1, amountMinor: '300' }],
    };
    await post('/accounting/notes/drafts', note).expect(409); // nothing to approve yet
    await put('/accounting/settings/draft-approval', {
      kinds: ['credit_note'],
    }).expect(200);
    await post('/accounting/notes', note).expect(409);
    await post('/accounting/invoices/sales-return', {
      partyId: customerIn.id,
      date: '2026-06-20',
      currency: 'INR',
      idempotencyKey: key(),
      items: [{ ledgerId: income, amountMinor: '10' }],
    }).expect(409);
    await post('/accounting/notes/drafts', {
      ...note,
      items: [{ itemNo: 1, amountMinor: '1001' }],
    }).expect(400);
    const draft = (await post('/accounting/notes/drafts', note).expect(201))
      .body;
    expect(draft).toMatchObject({ status: 'submitted', totalMinor: '300' });
    const done = await approve(draft.id);
    expect(done.status).toBe('posted');
    expect(
      (await get(`/accounting/notes/returnable/${invoice.id}`).expect(200)).body
        .items[0].leftMinor,
    ).toBe('700');
    // Every number issued is a voucher that exists: the trial run left no gap.
    const numbers = await raw(
      sql`SELECT count(*)::int AS n, max(number_value)::int AS top FROM ac_vouchers v
        JOIN ac_voucher_types t ON t.id = v.voucher_type_id WHERE t.kind = 'credit_note'`,
    );
    expect(numbers.rows[0]).toEqual({ n: 1, top: 1 });
  });

  it('raises one draft per key, and caps each bill of a voucher on its own', async () => {
    const invoice = await raise('1000');
    const body = {
      date: '2026-06-20',
      amountMinor: '100',
      expenseLedgerId: badDebt,
      idempotencyKey: key(),
    };
    const url = `/accounting/bills/${invoice.bills[0].id}/write-off`;
    const first = (await post(url, body).expect(201)).body;
    expect((await post(url, body).expect(201)).body.id).toBe(first.id);
    const shown = (
      await get(`/accounting/voucher-drafts/${first.id}`).expect(200)
    ).body;
    expect(shown.about).toMatchObject({ party: 'Local' });

    const types = (await get('/accounting/voucher-types?limit=50')).body.rows;
    const control = (await get(`/accounting/parties/${customerIn.id}`)).body
      .receivableLedgerId;
    const two = (
      await post('/accounting/vouchers', {
        voucherTypeId: types.find((t: any) => t.kind === 'journal').id,
        voucherDate: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        lines: [
          ...['A', 'B'].map((n) => ({
            ledgerId: control,
            side: 'debit',
            minor: '1000',
            bill: { billNo: `TWO-${n}` },
          })),
          { ledgerId: income, side: 'credit', minor: '2000' },
        ],
      }).expect(201)
    ).body;
    const [a] = two.bills;
    const settle = (amountMinor: string) =>
      post(`/accounting/bills/${a.id}/settle`, {
        date: '2026-06-20',
        amountMinor,
        moneyLedgerId: cash,
        idempotencyKey: key(),
      });
    await settle('1500').expect(409);
    await settle('1000').expect(201);
  });
});
