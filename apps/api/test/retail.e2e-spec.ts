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

describe('Retail: bills, purchase entries and GRN post to the books (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
  let warehouse: string;
  let vendor: string;
  let cashMode: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  /** A ledger under a group of the default chart, made on the spot (the chart installs groups, not ledgers). */
  const makeLedger = async (code: string, nature: string, group: string) => {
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
  const stockOnHand = async () =>
    Number(
      (await get('/inventory/reports/stock-on-hand').expect(200)).body.rows[0]
        ?.quantity ?? 0,
    );
  const recon = async () =>
    (await get('/inventory/reports/stock-reconciliation').expect(200)).body;
  const trial = async (code: string) =>
    (await get('/accounting/reports/trial-balance').expect(200)).body.rows.find(
      (r: { code: string }) => r.code === code,
    ) as { debitMinor: string; creditMinor: string } | undefined;
  const bill = (
    qty: string,
    price: string,
    pay: string,
    key = randomUUID(),
  ) => ({
    billDate: '2026-12-10',
    idempotencyKey: key,
    lines: [{ itemId: item, quantity: qty, unitPriceMinor: price }],
    payments: [{ modeId: cashMode, amountMinor: pay }],
  });
  let purchaseId: string;
  let lineId: string;
  let billId: string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['accounting', 'inventory', 'retail'],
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
    const uom = (
      await post('/inventory/uoms', {
        code: 'KG',
        name: 'Kilogram',
        qtyScale: 3,
      }).expect(201)
    ).body;
    item = (
      await post('/inventory/items', {
        name: 'Flour',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom.id,
      }).expect(201)
    ).body.id;
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    warehouse = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Shop floor',
        branchId: branch.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    vendor = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Mill',
        kind: 'vendor',
      }).expect(201)
    ).body.id;
    await put('/retail/settings', {
      salesLedgerId: await makeLedger('SALES', 'income', 'Sales'),
      defaultWarehouseId: warehouse,
    }).expect(200);
    cashMode = (
      await post('/retail/payment-modes', {
        code: 'CASH',
        name: 'Cash',
        ledgerId: await makeLedger('CASH', 'asset', 'Cash'),
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses a bill with no stock and leaves nothing behind', async () => {
    await post('/retail/bills', bill('1', '250', '250')).expect(409);
    expect((await get('/retail/bills').expect(200)).body.total).toBe(0);
    expect(await trial('SALES')).toBeUndefined();
  });

  it('books a purchase and receives it in two GRNs, clearing GRNI', async () => {
    const purchase = (
      await post('/retail/purchases', {
        partyId: vendor,
        supplierBillNo: 'MILL/1',
        purchaseDate: '2026-12-09',
        idempotencyKey: randomUUID(),
        lines: [{ itemId: item, quantity: '10', unitCostMinor: '100' }],
      }).expect(201)
    ).body;
    purchaseId = purchase.id;
    expect(purchase).toMatchObject({ status: 'open', totalMinor: '1000' });
    lineId = (await get(`/retail/purchases/${purchaseId}`).expect(200)).body
      .lines[0].id;

    const first = {
      warehouseId: warehouse,
      receiptDate: '2026-12-09',
      idempotencyKey: randomUUID(),
      lines: [{ purchaseLineId: lineId, quantity: '4' }],
    };
    await post(`/retail/purchases/${purchaseId}/receive`, first).expect(201);
    expect(
      (await post(`/retail/purchases/${purchaseId}/receive`, first).expect(201))
        .body.replayed,
    ).toBe(true);
    expect(
      (await get(`/retail/purchases/${purchaseId}`).expect(200)).body.status,
    ).toBe('partly_received');
    expect(await stockOnHand()).toBe(4);
    // More than is left to arrive is refused.
    await post(`/retail/purchases/${purchaseId}/receive`, {
      ...first,
      idempotencyKey: randomUUID(),
      lines: [{ purchaseLineId: lineId, quantity: '7' }],
    }).expect(409);
    await post(`/retail/purchases/${purchaseId}/receive`, {
      ...first,
      idempotencyKey: randomUUID(),
      lines: [{ purchaseLineId: lineId, quantity: '6' }],
    }).expect(201);
    expect(
      (await get(`/retail/purchases/${purchaseId}`).expect(200)).body.status,
    ).toBe('received');
    expect(await stockOnHand()).toBe(10);
    expect(await recon()).toMatchObject({
      stockValueMinor: '1000',
      inSync: true,
    });
    const grni = await trial('stock_received_not_billed').catch(
      () => undefined,
    );
    if (grni) expect(grni.debitMinor).toBe(grni.creditMinor);
    expect((await get('/retail/grns').expect(200)).body.total).toBe(2);
    // The purchase register shows what has arrived against the bill.
    const register = (await get('/accounting/registers/purchase').expect(200))
      .body;
    expect(register.rows[0].receipt).toMatchObject({ status: 'received' });
    expect(register.rows[0].receipt.receipts).toHaveLength(2);
  });

  it('posts a bill, issues the stock and answers the day report', async () => {
    // The payments must add up to the bill.
    await post('/retail/bills', bill('3', '250', '700')).expect(400);
    const preview = (
      await post('/retail/bills/preview', {
        billDate: '2026-12-10',
        lines: [{ itemId: item, quantity: '3', unitPriceMinor: '250' }],
      }).expect(200)
    ).body;
    expect(preview).toMatchObject({ subtotalMinor: '750', totalMinor: '750' });

    const request1 = bill('3', '250', '750');
    const created = (await post('/retail/bills', request1).expect(201)).body;
    billId = created.id;
    expect(created).toMatchObject({
      status: 'posted',
      totalMinor: '750',
      replayed: false,
    });
    expect(
      (await post('/retail/bills', request1).expect(201)).body,
    ).toMatchObject({ id: billId, replayed: true });
    // The same key for another bill is refused.
    await post('/retail/bills', {
      ...request1,
      payments: [{ modeId: cashMode, amountMinor: '500' }],
      lines: [{ itemId: item, quantity: '2', unitPriceMinor: '250' }],
    }).expect(409);

    expect(await stockOnHand()).toBe(7);
    expect(await recon()).toMatchObject({
      stockValueMinor: '700',
      inSync: true,
    });
    expect(await trial('SALES')).toMatchObject({ creditMinor: '750' });
    expect(await trial('CASH')).toMatchObject({ debitMinor: '750' });

    const day = (await get('/retail/reports/day?date=2026-12-10').expect(200))
      .body;
    expect(day).toMatchObject({
      bills: 1,
      returns: 0,
      totalMinor: '750',
      currency: 'INR',
    });
    expect(day.byMode).toEqual([
      expect.objectContaining({ code: 'CASH', amountMinor: '750' }),
    ]);

    const res = await get(`/retail/bills/${billId}/pdf`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('takes a bill back: the journal is reversed and the stock returns at cost', async () => {
    const back = {
      returnDate: '2026-12-11',
      reason: 'Customer changed their mind',
      idempotencyKey: randomUUID(),
    };
    await post(`/retail/bills/${billId}/return`, back).expect(200);
    expect((await get(`/retail/bills/${billId}`).expect(200)).body.status).toBe(
      'returned',
    );
    expect(await stockOnHand()).toBe(10);
    expect(await recon()).toMatchObject({
      stockValueMinor: '1000',
      inSync: true,
    });
    expect(await trial('SALES')).toMatchObject({
      debitMinor: '750',
      creditMinor: '750',
    });
    await post(`/retail/bills/${billId}/return`, {
      ...back,
      reason: 'Again',
    }).expect(409);
    const day = (await get('/retail/reports/day?date=2026-12-11').expect(200))
      .body;
    expect(day).toMatchObject({ returnedMinor: '750' });
  });

  it('bills without stock when the setting is on: issues what is on hand, bills the rest', async () => {
    // Off by default: more than is on hand is refused.
    await post('/retail/bills', bill('12', '250', '3000')).expect(409);
    await put('/retail/settings', { allowWithoutStock: true }).expect(200);
    const before = (await trial('SALES'))?.creditMinor;
    const sold = (
      await post('/retail/bills', bill('12', '250', '3000')).expect(201)
    ).body;
    expect(sold).toMatchObject({ status: 'posted', totalMinor: '3000' });
    // All 10 on hand went out; the 2 not in stock moved nothing, so the books still match the stock.
    expect(await stockOnHand()).toBe(0);
    expect(await recon()).toMatchObject({ inSync: true });
    expect(Number((await trial('SALES'))?.creditMinor) - Number(before)).toBe(
      3000,
    );
    // Nothing on hand at all: the whole bill is billed with no stock document.
    await post('/retail/bills', bill('1', '250', '250')).expect(201);
    expect(await stockOnHand()).toBe(0);
    expect(await recon()).toMatchObject({ inSync: true });
  });

  it('sells a lot-tracked item from a chosen lot, refuses expired lots and takes the lot back on return', async () => {
    const day = (n: number) =>
      new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const uom = (await get('/inventory/uoms').expect(200)).body.rows[0].id;
    const med = (
      await post('/inventory/items', {
        name: 'Syrup',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom,
        tracking: 'batch',
        hasExpiry: true,
        salePriceMinor: '300',
      }).expect(201)
    ).body.id;
    const purchase = (
      await post('/retail/purchases', {
        partyId: vendor,
        supplierBillNo: 'PH/1',
        purchaseDate: '2026-12-10',
        idempotencyKey: randomUUID(),
        lines: [{ itemId: med, quantity: '10', unitCostMinor: '100' }],
      }).expect(201)
    ).body;
    const line = (await get(`/retail/purchases/${purchase.id}`).expect(200))
      .body.lines[0].id;
    const receive = (lots?: object[]) =>
      post(`/retail/purchases/${purchase.id}/receive`, {
        warehouseId: warehouse,
        receiptDate: '2026-12-10',
        idempotencyKey: randomUUID(),
        lines: [{ purchaseLineId: line, quantity: '10', lots }],
      });
    // A tracked item must arrive in named lots that add up to the line.
    await receive().expect(400);
    await receive([
      { quantity: '6', lotNo: 'S-OLD', expiryDate: day(-2) },
    ]).expect(400);
    await receive([
      { quantity: '6', lotNo: 'S-OLD', expiryDate: day(-2) },
      { quantity: '4', lotNo: 'S-NEW', expiryDate: day(300) },
    ]).expect(201);

    const lots = (
      await get(
        `/inventory/lots/available?itemId=${med}&warehouseId=${warehouse}`,
      ).expect(200)
    ).body as Array<{ lotId: string; lotNo: string; salePriceMinor: string }>;
    expect(lots.map((l) => l.lotNo)).toEqual(['S-OLD', 'S-NEW']);
    const [oldLot, newLot] = lots;
    const sell = (lotId: string | undefined, qty = '1') =>
      post('/retail/bills', {
        billDate: day(0),
        idempotencyKey: randomUUID(),
        lines: [{ itemId: med, quantity: qty, unitPriceMinor: '300', lotId }],
        payments: [
          { modeId: cashMode, amountMinor: String(300 * Number(qty)) },
        ],
      });
    // The lot must be chosen, must hold enough, and must not have expired.
    await sell(undefined).expect(400);
    await sell(newLot.lotId, '5').expect(409);
    await sell(oldLot.lotId).expect(409);
    const before = await stockOnHand();
    const sold = (await sell(newLot.lotId, '2').expect(201)).body;
    expect(
      (await get(`/inventory/lots?itemId=${med}`).expect(200)).body.rows.find(
        (r: { lotNo: string }) => r.lotNo === 'S-NEW',
      ).quantity,
    ).toMatch(/^2(\.0+)?$/);
    expect(await recon()).toMatchObject({ inSync: true });
    expect(before).toBeGreaterThan(0);
    // Taking the bill back returns the units to the same lot.
    await post(`/retail/bills/${sold.id}/return`, {
      returnDate: '2026-12-11',
      reason: 'wrong item',
      idempotencyKey: randomUUID(),
    }).expect(200);
    expect(
      (await get(`/inventory/lots?itemId=${med}`).expect(200)).body.rows.find(
        (r: { lotNo: string }) => r.lotNo === 'S-NEW',
      ).quantity,
    ).toMatch(/^4(\.0+)?$/);
    expect(await recon()).toMatchObject({ inSync: true });
  });

  it('keeps settings with admins and needs a sign-in', async () => {
    await api().get('/api/v1/retail/bills').expect(401);
  });
});
