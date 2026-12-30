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

describe('Foreign-currency documents (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let viewerToken: string;
  let memberToken: string;
  let income: string;
  let expense: string;
  let bank: string;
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
    bank = await ledger('BNK-1', 'asset', 'Bank');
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

  const invoice = (over: Record<string, unknown> = {}) => ({
    kind: 'sales',
    partyId: customer.id,
    date: '2026-06-01',
    currency: 'USD',
    rate: '80',
    idempotencyKey: key(),
    items: [{ ledgerId: income, foreignMinor: '10000' }],
    ...over,
  });
  const payment = (foreignMinor: string, rate: string) => ({
    date: '2026-06-20',
    rate,
    ledgerId: bank,
    foreignMinor,
    idempotencyKey: key(),
  });
  type FxBill = {
    billId: string;
    voucherId: string;
    foreignOutstanding: string;
    baseOutstanding: string;
    baseMinor: string;
  };
  const billOf = async (voucherId: string) =>
    (await get('/accounting/fx/bills?limit=200').expect(200)).body.rows.find(
      (b: FxBill) => b.voucherId === voucherId,
    ) as FxBill;
  const raise = async (over: Record<string, unknown> = {}) => {
    const res = await post('/accounting/fx/invoices', invoice(over)).expect(
      201,
    );
    return billOf(res.body.id as string);
  };
  const settle = (billId: string, body: object, t = token) =>
    post(`/accounting/fx/bills/${billId}/settle`, body, t);
  /** Ledger name to signed amount (debit positive), checking that the voucher balances. */
  const lines = async (voucherId: string) => {
    const v = (await get(`/accounting/vouchers/${voucherId}`).expect(200)).body;
    const signed = (v.lines as Array<Record<string, string>>).map((l) => ({
      ledgerId: l.ledgerId,
      amount: BigInt(l.debitMinor) - BigInt(l.creditMinor),
    }));
    expect(signed.reduce((s, l) => s + l.amount, 0n)).toBe(0n);
    return signed;
  };
  const amountOn = async (voucherId: string, ledgerId: string) =>
    (await lines(voucherId))
      .filter((l) => l.ledgerId === ledgerId)
      .reduce((s, l) => s + l.amount, 0n);

  it('posts a foreign invoice in base currency and keeps the foreign amount', async () => {
    const bill = await raise();
    expect(bill).toMatchObject({
      baseMinor: '800000',
      baseOutstanding: '800000',
      foreignOutstanding: '10000',
    });
    expect(await amountOn(bill.voucherId, income)).toBe(-800000n);
  });

  it('books a gain in the receipt and clears both balances over two payments', async () => {
    const bill = await raise({
      items: [{ ledgerId: income, foreignMinor: '300' }],
      rate: '3.335',
    });
    expect(bill.baseMinor).toBe('1000');
    const first = (await settle(bill.billId, payment('100', '4')).expect(201))
      .body;
    expect(await amountOn(first.voucherId, bank)).toBe(400n);
    expect(await amountOn(first.voucherId, customer.receivableLedgerId)).toBe(
      -333n,
    );
    expect(await billOf(bill.voucherId)).toMatchObject({
      foreignOutstanding: '200',
      baseOutstanding: '667',
    });
    const last = (await settle(bill.billId, payment('200', '3')).expect(201))
      .body;
    // 600 received for the 667 still carried: a loss of 67.
    expect(await amountOn(last.voucherId, customer.receivableLedgerId)).toBe(
      -667n,
    );
    expect(await amountOn(last.voucherId, bank)).toBe(600n);
    expect((await lines(last.voucherId)).length).toBe(3);
    expect(await billOf(bill.voucherId)).toMatchObject({
      foreignOutstanding: '0',
      baseOutstanding: '0',
    });
    await settle(bill.billId, payment('1', '3')).expect(400);
  });

  it('works out gain and loss the other way round for a payable', async () => {
    const res = await post(
      '/accounting/fx/invoices',
      invoice({
        kind: 'purchase',
        partyId: vendor.id,
        billNo: 'US-77',
        items: [{ ledgerId: expense, foreignMinor: '1000' }],
      }),
    ).expect(201);
    const bill = await billOf(res.body.id);
    const paid = (await settle(bill.billId, payment('1000', '75')).expect(201))
      .body;
    expect(await amountOn(paid.voucherId, vendor.payableLedgerId)).toBe(80000n);
    expect(await amountOn(paid.voucherId, bank)).toBe(-75000n);
    const difference = (await lines(paid.voucherId)).find(
      (l) => l.ledgerId !== bank && l.ledgerId !== vendor.payableLedgerId,
    );
    expect(difference?.amount).toBe(-5000n);
  });

  it('uses the minor units of each currency', async () => {
    const yen = await raise({
      currency: 'JPY',
      rate: '0.55',
      items: [{ ledgerId: income, foreignMinor: '1000' }],
    });
    expect(yen.baseMinor).toBe('55000');
    const dinar = await raise({
      currency: 'KWD',
      rate: '270',
      items: [{ ledgerId: income, foreignMinor: '1234' }],
    });
    expect(dinar.baseMinor).toBe('33318');
  });

  it('replays the same request and refuses a reused key for another', async () => {
    const body = invoice();
    const one = (await post('/accounting/fx/invoices', body).expect(201)).body;
    const two = (await post('/accounting/fx/invoices', body).expect(201)).body;
    expect(two.id).toBe(one.id);
    // Same base amount, different foreign amount and rate.
    await post('/accounting/fx/invoices', {
      ...body,
      rate: '40',
      items: [{ ledgerId: income, foreignMinor: '20000' }],
    }).expect(409);
    const bill = await billOf(one.id);
    const pay = payment('5000', '80');
    const a = (await settle(bill.billId, pay).expect(201)).body;
    const b = (await settle(bill.billId, pay).expect(201)).body;
    expect(b).toEqual({ voucherId: a.voucherId, replayed: true });
    await settle(bill.billId, { ...pay, rate: '81' }).expect(409);
    expect((await billOf(one.id)).foreignOutstanding).toBe('5000');
  });

  it('restores what is owed when a payment is undone', async () => {
    const bill = await raise();
    const paid = (await settle(bill.billId, payment('10000', '82')).expect(201))
      .body;
    // The voucher cannot go while it still settles the bill.
    await post(`/accounting/vouchers/${paid.voucherId}/reverse`, {
      voucherDate: '2026-06-21',
      idempotencyKey: key(),
    }).expect(409);
    const allocations = (
      await get(`/accounting/bills/${bill.billId}/allocations`).expect(200)
    ).body;
    const allocation = allocations.allocations[0];
    await post(`/accounting/allocations/${allocation.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    expect(await billOf(bill.voucherId)).toMatchObject({
      foreignOutstanding: '10000',
      baseOutstanding: '800000',
    });
    // The freed money carries an exchange difference, so it cannot be moved to another bill.
    const other = (
      await post('/accounting/invoices/sales', {
        partyId: customer.id,
        date: '2026-06-01',
        currency: 'INR',
        idempotencyKey: key(),
        items: [{ ledgerId: income, amountMinor: '5000' }],
      }).expect(201)
    ).body;
    const open = (await get('/accounting/bills?limit=100').expect(200)).body
      .rows as Array<{ id: string; voucherId: string }>;
    await post(
      `/accounting/bills/${open.find((b) => b.voucherId === other.id)!.id}/allocate`,
      {
        settlementVoucherId: paid.voucherId,
        settlementLineNo: 1,
        amountMinor: '1',
        idempotencyKey: key(),
      },
    ).expect(409);
    await post('/accounting/settlements/auto-allocate', {
      settlementVoucherId: paid.voucherId,
      settlementLineNo: 1,
      idempotencyKey: key(),
    }).expect(409);
    await post(`/accounting/vouchers/${paid.voucherId}/reverse`, {
      voucherDate: '2026-06-21',
      idempotencyKey: key(),
    }).expect(201);
    await settle(bill.billId, payment('10000', '81')).expect(201);
    expect(await billOf(bill.voucherId)).toMatchObject({
      foreignOutstanding: '0',
      baseOutstanding: '0',
    });
  });

  it('takes plain dates and a real cash or bank ledger only', async () => {
    await post(
      '/accounting/fx/invoices',
      invoice({ date: '2026-06-01T10:00:00Z' }),
    ).expect(400);
    const bill = await raise();
    await settle(bill.billId, {
      ...payment('100', '80'),
      date: '2026-06-20T00:00:00Z',
    }).expect(400);
    await settle(bill.billId, {
      ...payment('100', '80'),
      ledgerId: customer.receivableLedgerId,
    }).expect(400);
    await settle(bill.billId, payment('100', '80'), memberToken).expect(403);
  });

  it('keeps ordinary allocation away from a foreign bill', async () => {
    const bill = await raise();
    const paid = (await settle(bill.billId, payment('100', '80')).expect(201))
      .body;
    await post(`/accounting/bills/${bill.billId}/allocate`, {
      settlementVoucherId: paid.voucherId,
      settlementLineNo: 1,
      amountMinor: '1',
      idempotencyKey: key(),
    }).expect(409);
  });

  it('refuses the base currency, no rate, no right and bad input', async () => {
    await post('/accounting/fx/invoices', invoice({ currency: 'INR' })).expect(
      400,
    );
    await post('/accounting/fx/invoices', invoice({ rate: '0' })).expect(400);
    await post('/accounting/fx/invoices', invoice({ rate: undefined })).expect(
      400,
    );
    await post(
      '/accounting/fx/invoices',
      invoice({ kind: 'purchase', partyId: vendor.id }),
    ).expect(400);
    await post('/accounting/fx/invoices', invoice(), viewerToken).expect(403);
  });

  it('revalues open bills at a closing rate and takes it back the next day', async () => {
    const asOf = '2026-07-31';
    const all = (await get('/accounting/fx/bills?limit=200').expect(200)).body
      .rows as Array<{ currency: string }>;
    const rates = [...new Set(all.map((b) => b.currency))].map((currency) => ({
      currency,
      rate: currency === 'USD' ? '90' : '1',
    }));
    const url = '/accounting/fx/revaluation';
    await post(`${url}/preview`, { asOf, rates: [] }).expect(400);
    const preview = (await post(`${url}/preview`, { asOf, rates }).expect(200))
      .body as {
      rows: Array<{
        currency: string;
        direction: string;
        foreignMinor: string;
        carriedMinor: string;
        gainMinor: string;
      }>;
      adjustmentMinor: string;
    };
    const usd = preview.rows.find(
      (r) => r.currency === 'USD' && r.direction === 'receivable',
    )!;
    expect(BigInt(usd.gainMinor)).toBe(
      BigInt(usd.foreignMinor) * 90n - BigInt(usd.carriedMinor),
    );
    const book = { asOf, rates, idempotencyKey: key() };
    await post(url, book, viewerToken).expect(403);
    await post(url, book).expect(201);
    await post(url, { ...book, idempotencyKey: key() }).expect(409);
    const on = async (to: string) => {
      const { rows } = (
        await get(`/accounting/reports/trial-balance?to=${to}`).expect(200)
      ).body as {
        rows: Array<{
          code: string;
          closingDebitMinor: string;
          closingCreditMinor: string;
        }>;
      };
      const row = rows.find((r) => r.code === 'SYS-FX-REVALUATION');
      return row
        ? BigInt(row.closingDebitMinor) - BigInt(row.closingCreditMinor)
        : 0n;
    };
    expect(await on(asOf)).toBe(BigInt(preview.adjustmentMinor));
    expect(await on('2026-08-01')).toBe(0n);
  });

  it('keeps one company away from another', async () => {
    const bill = await raise();
    const other = await provisionTestTenant({ features: ['accounting'] });
    try {
      const theirs = (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', other.slug)
          .send({ email: other.ownerEmail, password: other.ownerPassword })
          .expect(201)
      ).body.accessToken as string;
      const list = await auth(
        api().get('/api/v1/accounting/fx/bills'),
        theirs,
      ).expect(200);
      expect(list.body.total).toBe(0);
      await settle(bill.billId, payment('1', '80'), theirs).expect(404);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
