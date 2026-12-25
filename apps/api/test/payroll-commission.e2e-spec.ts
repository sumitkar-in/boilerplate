import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Payroll commission from sales (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let person: string;
  let item: string;
  let cash: string;
  let expense: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const put = (url: string, body: object) =>
    api()
      .put(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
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
  const sell = async (
    qty: string,
    total: string,
    salespersonId?: string,
    billDate = '2026-12-10',
  ) =>
    (
      await post('/retail/bills', {
        billDate,
        idempotencyKey: randomUUID(),
        salespersonId,
        lines: [{ itemId: item, quantity: qty, unitPriceMinor: '10000' }],
        payments: [{ modeId: cash, amountMinor: total }],
      }).expect(201)
    ).body.id as string;
  const commission = async () =>
    (await get('/payroll/commission?upTo=2026-12-31').expect(200))
      .body as Array<{ baseMinor: string; amountMinor: string }>;
  const pay = async () =>
    (
      await post('/payroll/commission', {
        upTo: '2026-12-31',
        month: '2027-01',
        expenseLedgerId: expense,
      }).expect(201)
    ).body as { created: number };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: [
        'payroll',
        'people',
        'employees',
        'departments',
        'accounting',
        'inventory',
        'retail',
      ],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/payroll/rules/install').expect(201);
    expense = await ledger('COMM', 'expense', 'Operating Expenses');
    const net = await ledger('NETPAY', 'liability', 'Current Liabilities');
    await put('/payroll/settings', { netPayableLedgerId: net }).expect(200);
    const uom = (
      await post('/inventory/uoms', {
        code: 'PC',
        name: 'Piece',
        qtyScale: 0,
      }).expect(201)
    ).body.id;
    item = (
      await post('/inventory/items', {
        name: 'Lamp',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom,
      }).expect(201)
    ).body.id;
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const warehouse = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Shop',
        branchId: branch.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    await put('/retail/settings', {
      salesLedgerId: await ledger('SALES', 'income', 'Sales'),
      defaultWarehouseId: warehouse,
      allowWithoutStock: true,
    }).expect(200);
    cash = (
      await post('/retail/payment-modes', {
        code: 'CASH',
        name: 'Cash',
        ledgerId: await ledger('CASH', 'asset', 'Cash'),
      }).expect(201)
    ).body.id;
    person = (
      await post('/employees', {
        name: 'Seller',
        phone: '+919800000902',
        email: 'seller@example.com',
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('pays once on sales less returns, at the dated rate', async () => {
    const people = (await get('/retail/salespeople').expect(200)).body;
    expect(people).toEqual([{ id: person, name: 'Seller' }]);
    await post('/retail/bills', {
      billDate: '2026-12-10',
      idempotencyKey: randomUUID(),
      salespersonId: randomUUID(),
      lines: [{ itemId: item, quantity: '1', unitPriceMinor: '10000' }],
      payments: [{ modeId: cash, amountMinor: '10000' }],
    }).expect(400);
    const first = await sell('3', '30000', person);
    await sell('1', '10000');
    // No rate yet, so nothing is earned.
    expect(await commission()).toEqual([]);
    await post('/payroll/rules', {
      key: 'commission',
      effectiveFrom: '2026-04-01',
      value: { rateBp: 10001 },
    }).expect(400);
    await post('/payroll/rules', {
      key: 'commission',
      effectiveFrom: '2026-04-01',
      value: { rateBp: 250 },
    }).expect(201);
    await post(`/retail/sales-returns/source/${first}`, {
      returnDate: '2026-12-11',
      reason: 'damaged',
      idempotencyKey: randomUUID(),
      lines: [{ lineNo: 1, quantity: '1' }],
      refunds: [{ modeId: cash, amountMinor: '10000' }],
    }).expect(201);
    expect(await commission()).toMatchObject([
      { baseMinor: '20000', amountMinor: '500' },
    ]);
    expect(await pay()).toEqual({ created: 1 });
    expect(await pay()).toEqual({ created: 0 });
    expect(await commission()).toEqual([]);

    // A sale taken back after it was paid on reduces what comes next.
    const second = await sell('1', '10000', person);
    await post(`/retail/bills/${second}/return`, {
      returnDate: '2026-12-12',
      reason: 'changed mind',
      idempotencyKey: randomUUID(),
    }).expect(200);
    expect(await commission()).toMatchObject([
      { baseMinor: '0', amountMinor: '0' },
    ]);
  });

  it('takes a return back at the rate of the sale, not of the day', async () => {
    const takeBack = (id: string) =>
      post(`/retail/bills/${id}/return`, {
        returnDate: '2026-12-21',
        reason: 'changed mind',
        idempotencyKey: randomUUID(),
      }).expect(200);
    const rate = (effectiveFrom: string, rateBp: number) =>
      post('/payroll/rules', {
        key: 'commission',
        effectiveFrom,
        value: { rateBp },
      }).expect(201);
    // Sold before there was any rate, then returned after one: nothing either way.
    const early = await sell('1', '10000', person, '2026-03-10');
    await takeBack(early);
    expect(await commission()).toMatchObject([
      { baseMinor: '0', amountMinor: '0' },
    ]);
    const old = await sell('2', '20000', person, '2026-12-14');
    await rate('2026-12-20', 1000);
    await sell('2', '20000', person, '2026-12-20');
    await takeBack(old);
    // 2.5% of 200.00 and back again, plus 10% of 200.00.
    expect(await commission()).toMatchObject([{ amountMinor: '2000' }]);
  });

  it('pays on the value before tax and after the bill discount, both ways', async () => {
    await post('/accounting/tax/presets/install').expect(201);
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    const code = (
      (await get('/accounting/tax-codes?limit=50').expect(200)).body
        .rows as Array<{ id: string; rateClass: string }>
    ).find((c) => c.rateClass === 'standard')!.id;
    await pay();
    const before = await commission();
    expect(before).toEqual([]);
    const draft = {
      billDate: '2026-12-22',
      priceInclusive: true,
      billDiscountMinor: '2000',
      lines: [
        {
          itemId: item,
          quantity: '2',
          unitPriceMinor: '10000',
          taxCodeId: code,
        },
      ],
    };
    const priced = (await post('/retail/bills/preview', draft).expect(200))
      .body as { subtotalMinor: string; taxMinor: string; totalMinor: string };
    // 200.00 with tax inside, less 20.00 off: the value before tax is lower still.
    expect(priced.totalMinor).toBe('18000');
    expect(BigInt(priced.taxMinor)).toBeGreaterThan(0n);
    const sold = (
      await post('/retail/bills', {
        ...draft,
        idempotencyKey: randomUUID(),
        salespersonId: person,
        payments: [{ modeId: cash, amountMinor: '18000' }],
      }).expect(201)
    ).body.id;
    expect(await commission()).toMatchObject([
      { baseMinor: priced.subtotalMinor },
    ]);
    const url = `/retail/sales-returns/source/${sold}`;
    const lines = [{ lineNo: 1, quantity: '1' }];
    const back = (await post(`${url}/preview`, { lines }).expect(200)).body as {
      subtotalMinor: string;
      totalMinor: string;
    };
    await post(url, {
      returnDate: '2026-12-23',
      reason: 'damaged',
      idempotencyKey: randomUUID(),
      lines,
      refunds: [{ modeId: cash, amountMinor: back.totalMinor }],
    }).expect(201);
    expect(await commission()).toMatchObject([
      {
        baseMinor: (
          BigInt(priced.subtotalMinor) - BigInt(back.subtotalMinor)
        ).toString(),
      },
    ]);
  });
});
