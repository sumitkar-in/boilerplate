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

describe('Accounting invoices and expenses (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let viewerToken: string;
  let tenantDb: TenantDbService;
  let income: string;
  let expense: string;
  let stock: string;
  let cash: string;
  let customer: { id: string; receivableLedgerId: string };
  let vendor: { id: string; payableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const key = () => `k-${randomUUID()}`;
  const ctx = () => ({ id: tenant.tenantId, schemaName: tenant.schemaName });
  const raw = (q: ReturnType<typeof sql>) =>
    tenantDb.withTenantDb(ctx(), (db) => db.execute(q));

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
  const exp = (over: Record<string, unknown> = {}) => ({
    date: '2026-06-03',
    currency: 'INR',
    idempotencyKey: key(),
    paidFromLedgerId: cash,
    items: [{ ledgerId: expense, amountMinor: '7500', narration: 'Taxi' }],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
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
    cash = await ledger('CASH-1', 'asset', 'Cash');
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

  it('serves the pickers the form loads: parties and ledgers, 500 rows, sorted by code', async () => {
    const parties = (
      await get('/accounting/parties?limit=500&sortBy=code').expect(200)
    ).body;
    expect(parties.rows.map((p: { code: string }) => p.code)).toEqual([
      'C001',
      'V001',
    ]);
    expect(parties.rows[0]).toMatchObject({ kind: 'customer', isActive: true });
    expect(parties.rows[0].receivableLedgerId).toEqual(expect.any(String));
    const ledgers = (
      await get('/accounting/ledgers?limit=500&sortBy=code').expect(200)
    ).body;
    expect(ledgers.rows.length).toBeGreaterThan(5);
    expect(ledgers.rows[0]).toEqual(
      expect.objectContaining({
        nature: expect.any(String),
        isSystem: expect.any(Boolean),
      }),
    );
  });

  describe('sales invoice', () => {
    it('posts an SI voucher whose bill number is the gapless voucher number', async () => {
      const res = (await post('/accounting/invoices/sales', sale()).expect(201))
        .body;
      expect(res.totalMinor).toBe('118000');
      expect(res.number).toMatch(/^SI/);
      expect(res.lines[0]).toMatchObject({
        debitMinor: '118000',
        ledgerId: customer.receivableLedgerId,
      });
      expect(
        res.lines.slice(1).map((l: { creditMinor: string }) => l.creditMinor),
      ).toEqual(['100000', '18000']);
      expect(res.bills).toHaveLength(1);
      expect(res.bills[0]).toMatchObject({
        billNo: res.number,
        direction: 'receivable',
        amountMinor: '118000',
        dueDate: '2026-12-31',
      });
      const b = (await get(`/accounting/bills/${res.bills[0].id}`).expect(200))
        .body;
      expect(b).toMatchObject({
        status: 'open',
        outstandingMinor: '118000',
        partyCode: 'C001',
      });
    });

    it('numbers consecutive invoices 1, 2, 3 with no gap, even across a rejected one', async () => {
      const a = (
        await post(
          '/accounting/invoices/sales',
          sale({ date: '2026-07-01' }),
        ).expect(201)
      ).body;
      await post(
        '/accounting/invoices/sales',
        sale({
          date: '2026-07-01',
          items: [{ ledgerId: expense, amountMinor: '1' }],
        }),
      ).expect(400);
      const b = (
        await post(
          '/accounting/invoices/sales',
          sale({ date: '2026-07-01' }),
        ).expect(201)
      ).body;
      expect(Number(b.numberValue) - Number(a.numberValue)).toBe(1);
      expect(b.bills[0].billNo).toBe(b.number);
    });

    it('replays the same key to the same invoice and number, and refuses it for a different one', async () => {
      const body = sale({ date: '2026-07-02' });
      const first = (await post('/accounting/invoices/sales', body).expect(201))
        .body;
      const again = (await post('/accounting/invoices/sales', body).expect(201))
        .body;
      expect(again.replayed).toBe(true);
      expect(again.id).toBe(first.id);
      expect(again.number).toBe(first.number);
      expect(again.bills[0].id).toBe(first.bills[0].id);
      await post('/accounting/invoices/sales', {
        ...body,
        items: [{ ledgerId: income, amountMinor: '1' }],
      }).expect(409);
      await post('/accounting/invoices/sales', {
        ...body,
        dueDate: '2027-01-31',
      }).expect(409);
    });

    it('can be settled against a receipt and then reversed once unallocated', async () => {
      const inv = (
        await post(
          '/accounting/invoices/sales',
          sale({ date: '2026-07-03' }),
        ).expect(201)
      ).body;
      const jv = (await get('/accounting/voucher-types?search=RV').expect(200))
        .body.rows[0].id;
      const rec = (
        await post('/accounting/vouchers', {
          voucherTypeId: jv,
          voucherDate: '2026-07-05',
          currency: 'INR',
          idempotencyKey: key(),
          lines: [
            { ledgerId: cash, side: 'debit', minor: '118000' },
            {
              ledgerId: customer.receivableLedgerId,
              side: 'credit',
              minor: '118000',
            },
          ],
        }).expect(201)
      ).body;
      await post(`/accounting/bills/${inv.bills[0].id}/allocate`, {
        settlementVoucherId: rec.id,
        settlementLineNo: 2,
        amountMinor: '118000',
        idempotencyKey: key(),
      }).expect(201);
      expect(
        (await get(`/accounting/bills/${inv.bills[0].id}`).expect(200)).body
          .status,
      ).toBe('settled');
      await post(`/accounting/vouchers/${inv.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(409); // live allocation
    });
  });

  describe('purchase invoice', () => {
    it('posts a PI voucher with a payable bill under the vendor invoice number', async () => {
      const body = purchase({ billNo: 'VEN/26/0457' });
      const res = (
        await post('/accounting/invoices/purchase', body).expect(201)
      ).body;
      expect(res.number).toMatch(/^PI/);
      expect(res.totalMinor).toBe('55000');
      expect(
        res.lines.map((l: { debitMinor: string; creditMinor: string }) => [
          l.debitMinor,
          l.creditMinor,
        ]),
      ).toEqual([
        ['50000', '0'],
        ['5000', '0'],
        ['0', '55000'],
      ]);
      expect(res.bills[0]).toMatchObject({
        billNo: 'VEN/26/0457',
        direction: 'payable',
        amountMinor: '55000',
      });
    });

    it('takes a bill number again after a reversal, and in another financial year', async () => {
      const enter = (over: object = {}) =>
        post(
          '/accounting/invoices/purchase',
          purchase({ billNo: 'AGAIN/1', ...over }),
        );
      const wrong = (await enter().expect(201)).body;
      const twice = await enter({ billNo: 'again/1' }).expect(409);
      expect(twice.body.message).toMatch(/bill with this number/);
      await post(`/accounting/vouchers/${wrong.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201);
      await enter().expect(201);
      await enter().expect(409);
      await enter({ date: '2027-07-01', dueDate: undefined }).expect(201);
    });

    it('keeps the date on the supplier invoice when it is booked later', async () => {
      const late = (over: object = {}) =>
        post(
          '/accounting/invoices/purchase',
          purchase({
            billNo: 'LATE/1',
            date: '2026-07-20',
            billDate: '2026-06-25',
            dueDate: undefined,
            ...over,
          }),
        );
      await late({ billDate: '2026-07-21' }).expect(400);
      const booked = (await late().expect(201)).body;
      expect(booked.voucherDate).toBe('2026-07-20');
      const bill = (
        await get(`/accounting/bills/${booked.bills[0].id}`).expect(200)
      ).body;
      expect(bill).toMatchObject({
        billDate: '2026-07-20',
        documentDate: '2026-06-25',
        dueDate: '2026-06-25',
      });
    });

    it('refuses a duplicate vendor invoice number (any case), and a missing one', async () => {
      await post(
        '/accounting/invoices/purchase',
        purchase({ billNo: 'DUP-1' }),
      ).expect(201);
      await post(
        '/accounting/invoices/purchase',
        purchase({ billNo: 'dup-1' }),
      ).expect(409);
      const { billNo: _omit, ...noNumber } = purchase();
      void _omit;
      await post('/accounting/invoices/purchase', noNumber).expect(400);
    });
  });

  describe('expenses', () => {
    it('books an expense paid now from cash as a PV voucher with no bill', async () => {
      const res = (await post('/accounting/expenses', exp()).expect(201)).body;
      expect(res.number).toMatch(/^PV/);
      expect(res.bills).toEqual([]);
      expect(
        res.lines.map(
          (l: {
            ledgerId: string;
            debitMinor: string;
            creditMinor: string;
          }) => [l.ledgerId, l.debitMinor, l.creditMinor],
        ),
      ).toEqual([
        [expense, '7500', '0'],
        [cash, '0', '7500'],
      ]);
    });

    it('books an expense on credit as a payable bill', async () => {
      const res = (
        await post(
          '/accounting/expenses',
          exp({
            paidFromLedgerId: undefined,
            partyId: vendor.id,
            billNo: 'EXP-CR-1',
            dueDate: '2026-08-01',
          }),
        ).expect(201)
      ).body;
      expect(res.number).toMatch(/^PI/);
      expect(res.bills[0]).toMatchObject({
        billNo: 'EXP-CR-1',
        direction: 'payable',
        amountMinor: '7500',
        dueDate: '2026-08-01',
      });
    });

    it('needs exactly one of paid-from or party, and a bill number on credit', async () => {
      await post(
        '/accounting/expenses',
        exp({ paidFromLedgerId: undefined }),
      ).expect(400);
      await post(
        '/accounting/expenses',
        exp({ partyId: vendor.id, billNo: 'X-1' }),
      ).expect(400); // both
      await post(
        '/accounting/expenses',
        exp({ paidFromLedgerId: undefined, partyId: vendor.id }),
      ).expect(400); // no bill number
      await post('/accounting/expenses', exp({ billNo: 'X-2' })).expect(400); // bill number on a paid expense
    });

    it('only expense ledgers can be items; only an asset can pay', async () => {
      await post(
        '/accounting/expenses',
        exp({ items: [{ ledgerId: stock, amountMinor: '1' }] }),
      ).expect(400);
      await post(
        '/accounting/expenses',
        exp({ paidFromLedgerId: income }),
      ).expect(400);
    });
  });

  describe('rules', () => {
    it('checks party kind, party existence, and that party and special ledgers are not used as items', async () => {
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: vendor.id }),
      ).expect(400);
      await post(
        '/accounting/invoices/purchase',
        purchase({ partyId: customer.id }),
      ).expect(400);
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: randomUUID() }),
      ).expect(404);
      await post(
        '/accounting/invoices/sales',
        sale({
          items: [{ ledgerId: customer.receivableLedgerId, amountMinor: '1' }],
        }),
      ).expect(400);
      await post(
        '/accounting/invoices/sales',
        sale({ items: [{ ledgerId: randomUUID(), amountMinor: '1' }] }),
      ).expect(404);
      const both = (
        await post('/accounting/parties', {
          code: 'B001',
          name: 'Both',
          kind: 'both',
        }).expect(201)
      ).body;
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: both.id }),
      ).expect(201);
      await post(
        '/accounting/invoices/purchase',
        purchase({ partyId: both.id }),
      ).expect(201);
    });

    it('validates amounts, items, dates and currency; the base currency and period lock still apply', async () => {
      for (const bad of [
        '0',
        '-5',
        '1.5',
        '01',
        'abc',
        '99999999999999999999',
      ]) {
        await post(
          '/accounting/invoices/sales',
          sale({ items: [{ ledgerId: income, amountMinor: bad }] }),
        ).expect(400);
      }
      await post('/accounting/invoices/sales', sale({ items: [] })).expect(400);
      await post(
        '/accounting/invoices/sales',
        sale({ date: '2026-02-30' }),
      ).expect(400);
      await post(
        '/accounting/invoices/sales',
        sale({ currency: 'USD' }),
      ).expect(400); // not the base currency
      await post(
        '/accounting/invoices/sales',
        sale({ idempotencyKey: 'short' }),
      ).expect(400);
      await auth(api().put('/api/v1/accounting/periods/lock'))
        .send({ lockedThrough: '2026-05-31', reason: 'Year close' })
        .expect(200);
      await post(
        '/accounting/invoices/sales',
        sale({ date: '2026-05-15' }),
      ).expect(409);
      await post(
        '/accounting/invoices/sales',
        sale({ date: '2026-06-15' }),
      ).expect(201);
    });

    it('needs an active voucher type of the right kind', async () => {
      await raw(
        sql`UPDATE ac_voucher_types SET is_active = false WHERE kind = 'sales'`,
      );
      await post(
        '/accounting/invoices/sales',
        sale({ date: '2026-07-20' }),
      ).expect(409);
      await raw(
        sql`UPDATE ac_voucher_types SET is_active = true WHERE kind = 'sales'`,
      );
      await post(
        '/accounting/invoices/sales',
        sale({ date: '2026-07-20' }),
      ).expect(201);
    });

    it('lets a member enter documents and refuses a viewer', async () => {
      await post(
        '/accounting/invoices/sales',
        sale({ date: '2026-07-21' }),
        memberToken,
      ).expect(201);
      await post(
        '/accounting/expenses',
        exp({ date: '2026-07-21' }),
        memberToken,
      ).expect(201);
      await post('/accounting/invoices/sales', sale(), viewerToken).expect(403);
      await post(
        '/accounting/invoices/purchase',
        purchase(),
        viewerToken,
      ).expect(403);
      await post('/accounting/expenses', exp(), viewerToken).expect(403);
    });
  });

  it('keeps the books consistent: trial balance balances and bills tie out to the party ledgers', async () => {
    const tb = (await get('/accounting/reports/trial-balance').expect(200))
      .body;
    expect(tb.balanced).toBe(true);
    for (const [party, side] of [
      [customer, 'receivableLedgerId'],
      [vendor, 'payableLedgerId'],
    ] as const) {
      const ledgerId = (party as Record<string, string>)[side];
      const direction =
        side === 'receivableLedgerId' ? 'receivable' : 'payable';
      const open = (
        await get(
          `/accounting/bills?partyId=${party.id}&direction=${direction}&status=open&limit=500`,
        ).expect(200)
      ).body.rows as Array<{ outstandingMinor: string }>;
      const outstanding = open.reduce(
        (s, b) => s + BigInt(b.outstandingMinor),
        0n,
      );
      const led = (
        await get(
          `/accounting/reports/ledger?ledgerId=${ledgerId}&limit=500`,
        ).expect(200)
      ).body;
      const closing = BigInt(led.closing.minor);
      expect(closing).toBe(outstanding); // no receipts or payments recorded for these ledgers except the settled one
    }
  });

  it('rounds an invoice to the rupee through the round-off ledger', async () => {
    const body = {
      partyId: customer.id,
      date: '2026-06-20',
      currency: 'INR',
      idempotencyKey: 'round-off-0001',
      roundOff: true,
      items: [{ ledgerId: income, amountMinor: '10060' }],
    };
    const made = (await post('/accounting/invoices/sales', body).expect(201))
      .body;
    expect(made.bills[0].amountMinor).toBe('10100');
    const { lines } = (await get(`/accounting/vouchers/${made.id}`).expect(200))
      .body as { lines: Array<{ creditMinor: string }> };
    expect(lines.map((l) => l.creditMinor)).toContain('40');
  });

  it('prints a sales invoice for the customer, and nothing else that way', async () => {
    const sold = (await post('/accounting/invoices/sales', sale()).expect(201))
      .body as { id: string };
    const res = await get(`/accounting/invoices/${sold.id}/pdf`).expect(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('invoice-');
    const bought = (
      await post('/accounting/invoices/purchase', {
        partyId: vendor.id,
        billNo: 'PRINT-1',
        date: '2026-06-20',
        currency: 'INR',
        idempotencyKey: 'print-buy-0001',
        items: [{ ledgerId: expense, amountMinor: '100' }],
      }).expect(201)
    ).body as { id: string };
    await get(`/accounting/invoices/${bought.id}/pdf`).expect(404);
  });

  it('suggests nothing for a description never booked, with AI off', async () => {
    const ask = (text: string) =>
      auth(api().get(`/api/v1/accounting/expense-suggestion?text=${text}`));
    expect((await ask('quarterly+zebra+audit').expect(200)).body).toEqual({
      ledgerId: null,
      source: null,
    });
    await ask('a').expect(400);
    // What was booked before is offered again.
    await auth(api().post('/api/v1/accounting/expenses'))
      .send(
        exp({
          items: [
            {
              ledgerId: expense,
              amountMinor: '900',
              narration: 'Courier parcel',
            },
          ],
        }),
      )
      .expect(201);
    expect((await ask('courier+charges').expect(200)).body).toEqual({
      ledgerId: expense,
      source: 'history',
    });
  });
});
