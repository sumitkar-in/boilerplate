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

describe('Accounting sales and purchase registers (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let tenantDb: TenantDbService;
  let token: string;
  let income: string;
  let expense: string;
  let cash: string;
  let codeId: Record<string, string>;
  let customerIn: { id: string; receivableLedgerId: string };
  let customerOut: { id: string };
  let vendor: { id: string; payableLedgerId: string };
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
    expense = await ledger('EXP-1', 'expense', 'Operating Expenses');
    cash = await ledger('CASH-1', 'asset', 'Cash');
    customerIn = (
      await post('/accounting/parties', {
        code: 'C-IN',
        name: 'Local',
        kind: 'customer',
      }).expect(201)
    ).body;
    customerOut = (
      await post('/accounting/parties', {
        code: 'C-OUT',
        name: 'Faraway',
        kind: 'customer',
      }).expect(201)
    ).body;
    vendor = (
      await post('/accounting/parties', {
        code: 'V1',
        name: 'Supplier',
        kind: 'vendor',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  type Row = Record<string, string | null> & { status: string };
  type Register = {
    rows: Row[];
    total: number;
    totals: Record<string, string>;
  };
  const register = async (side: 'sales' | 'purchase', query = '') =>
    (
      await get(
        `/accounting/registers/${side}?from=2026-06-01&to=2026-06-30${query}`,
      ).expect(200)
    ).body as Register;
  const movement = async (where: ReturnType<typeof sql>) =>
    BigInt(
      (
        (
          await raw(sql`SELECT COALESCE(sum(l.debit_minor - l.credit_minor), 0)::text AS n
            FROM ac_voucher_lines l JOIN ac_vouchers v ON v.id = l.voucher_id
            JOIN ac_ledgers g ON g.id = l.ledger_id
            WHERE v.voucher_date BETWEEN '2026-06-01' AND '2026-06-30' AND ${where}`)
        ).rows[0] as { n: string }
      ).n,
    );
  const sumOf = (t: Record<string, string>) =>
    ['cgst', 'sgst', 'igst', 'cess', 'otherTax'].reduce(
      (s, k) => s + BigInt(t[k]),
      0n,
    );
  let invoiceId: string;

  it('lists sales with returns and reversals, adding up to the sales and tax ledgers', async () => {
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    for (const [p, j] of [
      [customerIn.id, 'ST-A'],
      [customerOut.id, 'ST-B'],
      [vendor.id, 'ST-A'],
    ])
      await put(`/accounting/parties/${p}/tax-profile`, {
        jurisdictionCode: j,
      }).expect(200);
    invoiceId = (await post('/accounting/invoices/sales', sale()).expect(201))
      .body.id;
    const away = (
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: customerOut.id }),
      ).expect(201)
    ).body.id;
    await post(`/accounting/vouchers/${away}/reverse`, {
      voucherDate: '2026-06-05',
      idempotencyKey: key(),
    }).expect(201);
    await post('/accounting/invoices/sales-return', {
      partyId: customerIn.id,
      date: '2026-06-10',
      currency: 'INR',
      idempotencyKey: key(),
      items: [
        { ledgerId: income, amountMinor: '20000', taxCodeId: codeId['TAX-18'] },
      ],
    }).expect(201);

    const r = await register('sales');
    expect(r.total).toBe(4);
    expect(r.rows.map((x) => [x.status, x.value, x.total])).toEqual([
      ['posted', '100000', '118000'],
      ['reversed', '100000', '118000'],
      ['reversal', '-100000', '-118000'],
      ['posted', '-20000', '-23600'],
    ]);
    expect(r.totals).toMatchObject({
      value: '80000',
      cgst: '7200',
      sgst: '7200',
      igst: '0',
      total: '94400',
      outstanding: '118000',
    });
    // Income and output tax are credits, so their movement is negative.
    expect(await movement(sql`l.ledger_id = ${income}::uuid`)).toBe(-80000n);
    expect(await movement(sql`g.code LIKE 'TAXOUT-%'`)).toBe(-sumOf(r.totals));
    const paged = await register('sales', '&offset=3&limit=1');
    expect(paged.totals).toEqual(r.totals);
    const one = await register('sales', `&partyId=${customerOut.id}`);
    expect(one.totals.total).toBe('0');
    expect((await register('sales', '&search=nothing-like-this')).total).toBe(
      0,
    );
  });

  it('lists purchases with paid expenses and reverse charge, adding up to the ledgers', async () => {
    const bill = (over: Record<string, unknown>) =>
      post('/accounting/invoices/purchase', {
        partyId: vendor.id,
        billNo: `V-${randomUUID().slice(0, 6)}`,
        date: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        items: [
          {
            ledgerId: expense,
            amountMinor: '50000',
            taxCodeId: codeId['TAX-18'],
          },
        ],
        ...over,
      }).expect(201);
    await bill({});
    const reverse = await post('/accounting/invoices/purchase', {
      partyId: vendor.id,
      billNo: 'RC-1',
      date: '2026-06-03',
      currency: 'INR',
      idempotencyKey: key(),
      reverseCharge: true,
      items: [
        {
          ledgerId: expense,
          amountMinor: '50000',
          taxCodeId: codeId['TAX-18'],
        },
      ],
    });
    expect(reverse.body).toMatchObject({ totalMinor: expect.any(String) });
    await post('/accounting/expenses', {
      date: '2026-06-04',
      currency: 'INR',
      idempotencyKey: key(),
      paidFromLedgerId: cash,
      counterpartyJurisdiction: 'ST-A',
      items: [
        {
          ledgerId: expense,
          amountMinor: '10000',
          taxCodeId: codeId['TAX-18'],
        },
      ],
    }).expect(201);

    const r = await register('purchase');
    expect(r.rows.map((x) => [x.value, x.total, x.itc])).toEqual([
      ['50000', '59000', 'eligible'],
      ['50000', '50000', 'eligible'],
      ['10000', '11800', 'eligible'],
    ]);
    expect(r.rows[2].partyName).toBeNull();
    expect(r.totals).toMatchObject({ value: '110000', total: '120800' });
    expect(await movement(sql`l.ledger_id = ${expense}::uuid`)).toBe(110000n);
    expect(await movement(sql`g.code LIKE 'TAXIN-%'`)).toBe(sumOf(r.totals));
    // A reversed reverse-charge bill takes off exactly what it added.
    await post(`/accounting/vouchers/${r.rows[1].id}/reverse`, {
      voucherDate: '2026-06-20',
      idempotencyKey: key(),
    }).expect(201);
    const after = await register('purchase');
    expect(after.rows.at(-1)).toMatchObject({
      value: '-50000',
      total: '-50000',
    });
    expect(after.totals.total).toBe('70800');
    // Neither side picks up the other's documents.
    expect((await register('sales')).total).toBe(4);
  });

  it('shows what is paid, refuses a reversed range and keeps to the caller and tenant', async () => {
    const [bills] = [
      (await get(`/accounting/bills?partyId=${customerIn.id}`).expect(200))
        .body,
    ];
    expect(bills.total).toBe(1);
    expect(
      (await register('sales')).rows.find((x) => x.id === invoiceId),
    ).toMatchObject({
      paid: '0',
      outstanding: '118000',
      dueDate: '2026-12-31',
    });
    await get(
      '/accounting/registers/sales?from=2026-06-30&to=2026-06-01',
    ).expect(400);
    await api().get('/api/v1/accounting/registers/sales').expect(401);
    const other = await provisionTestTenant({ features: ['accounting'] });
    try {
      const theirs = await login(other.ownerEmail, other.ownerPassword, other);
      const seen = await api()
        .get('/api/v1/accounting/registers/sales')
        .set('Authorization', `Bearer ${theirs}`)
        .expect(200);
      expect(seen.body.total).toBe(0);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
