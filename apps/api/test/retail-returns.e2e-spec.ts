import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { LedgerVerifyService } from '../src/modules/accounting/ledger-verify.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Retail: line discounts and item-by-item returns (e2e)', () => {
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
  let purchaseId: string;
  let lineId: string;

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
    // Whatever these tests posted, the nightly check must find nothing wrong.
    expect(
      await new LedgerVerifyService(
        app.get(TenantDbService, { strict: false }),
        app.get(AuditLogService, { strict: false }),
      ).verify(tenant),
    ).toEqual([]);
    await teardownTestTenant(tenant);
    await app.close();
  });

  const balanced = async () => {
    const rows = (await get('/accounting/reports/trial-balance').expect(200))
      .body.rows as Array<{ debitMinor: string; creditMinor: string }>;
    const sum = (k: 'debitMinor' | 'creditMinor') =>
      rows.reduce((s, r) => s + BigInt(r[k]), 0n);
    expect(sum('debitMinor')).toBe(sum('creditMinor'));
  };
  let code: string;

  it('takes a discount off a purchase line, before tax, and previews what it posts', async () => {
    await post('/accounting/tax/presets/install').expect(201);
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    const codes = (await get('/accounting/tax-codes?limit=50').expect(200)).body
      .rows as Array<{ id: string; code: string; rateClass: string }>;
    code = codes.find((c) => c.rateClass === 'standard')!.id;
    await put(`/accounting/parties/${vendor}/tax-profile`, {
      jurisdictionCode: 'ST-A',
    }).expect(200);
    const lines = [
      {
        itemId: item,
        quantity: '10',
        unitCostMinor: '1000',
        discountMinor: '1000',
        taxCodeId: code,
      },
    ];
    const preview = await post('/retail/purchases/preview', {
      partyId: vendor,
      purchaseDate: '2026-12-09',
      lines,
    });
    expect(preview.body).toMatchObject({ subtotalMinor: '9000' });
    const purchase = (
      await post('/retail/purchases', {
        partyId: vendor,
        supplierBillNo: 'MILL/9',
        purchaseDate: '2026-12-09',
        idempotencyKey: randomUUID(),
        lines,
      }).expect(201)
    ).body;
    expect(purchase).toMatchObject({
      subtotalMinor: '9000',
      totalMinor: preview.body.totalMinor,
    });
    purchaseId = purchase.id;
    lineId = (await get(`/retail/purchases/${purchaseId}`).expect(200)).body
      .lines[0].id;
    await post(`/retail/purchases/${purchaseId}/receive`, {
      warehouseId: warehouse,
      receiptDate: '2026-12-09',
      idempotencyKey: randomUUID(),
      lines: [{ purchaseLineId: lineId, quantity: '10' }],
    }).expect(201);
    expect(await recon()).toMatchObject({
      stockValueMinor: '9000',
      inSync: true,
    });
  });

  it('returns a discounted, taxed bill item by item, adding up to exactly the sale', async () => {
    const lines = [
      {
        itemId: item,
        quantity: '3',
        unitPriceMinor: '1001',
        discountMinor: '100',
        taxCodeId: code,
      },
    ];
    const preview = (
      await post('/retail/bills/preview', {
        billDate: '2026-12-10',
        lines,
      }).expect(200)
    ).body;
    expect(preview.subtotalMinor).toBe('2903');
    const sold = (
      await post('/retail/bills', {
        billDate: '2026-12-10',
        idempotencyKey: randomUUID(),
        lines,
        payments: [{ modeId: cashMode, amountMinor: preview.totalMinor }],
      }).expect(201)
    ).body;
    const url = `/retail/sales-returns/source/${sold.id}`;
    const one = [{ lineNo: 1, quantity: '1' }];
    const worth = (await post(`${url}/preview`, { lines: one }).expect(200))
      .body.totalMinor as string;
    const body = {
      returnDate: '2026-12-11',
      reason: 'damaged',
      idempotencyKey: randomUUID(),
      lines: one,
      refunds: [{ modeId: cashMode, amountMinor: worth }],
    };
    // A walk-in bill must be refunded in full.
    await post(url, { ...body, refunds: [] }).expect(400);
    const first = (await post(url, body).expect(201)).body;
    expect((await post(url, body).expect(201)).body).toMatchObject({
      id: first.id,
      replayed: true,
    });
    expect(await stockOnHand()).toBe(8);
    // More than is left, and taking the whole bill back, are both refused.
    await post(`${url}/preview`, {
      lines: [{ lineNo: 1, quantity: '3' }],
    }).expect(400);
    await post(`/retail/bills/${sold.id}/return`, {
      returnDate: '2026-12-11',
      reason: 'all of it',
      idempotencyKey: randomUUID(),
    }).expect(409);
    const two = [{ lineNo: 1, quantity: '2' }];
    const rest = (await post(`${url}/preview`, { lines: two }).expect(200)).body
      .totalMinor as string;
    expect(BigInt(worth) + BigInt(rest)).toBe(BigInt(preview.totalMinor));
    await post(url, {
      ...body,
      idempotencyKey: randomUUID(),
      lines: two,
      refunds: [{ modeId: cashMode, amountMinor: rest }],
    }).expect(201);
    expect(await stockOnHand()).toBe(10);
    expect(await recon()).toMatchObject({
      stockValueMinor: '9000',
      inSync: true,
    });
    const source = (await get(url).expect(200)).body;
    expect(source.lines[0].returnableQuantity).toBe('0');
    expect(source.refundableMinor).toBe('0');
    expect((await get('/retail/sales-returns').expect(200)).body.total).toBe(2);
    await get(`/retail/sales-returns/${first.id}`).expect(200);
    const day = (await get('/retail/reports/day?date=2026-12-11').expect(200))
      .body;
    expect(day).toMatchObject({
      returns: 2,
      returnedMinor: preview.totalMinor,
    });
    await balanced();
  });

  it('sends received goods back to the supplier, no more than were received', async () => {
    const url = `/retail/purchase-returns/source/${purchaseId}`;
    const body = {
      returnDate: '2026-12-12',
      reason: 'damaged',
      warehouseId: warehouse,
      idempotencyKey: randomUUID(),
      lines: [{ lineNo: 1, quantity: '4' }],
    };
    const first = (await post(url, body).expect(201)).body;
    expect(first.subtotalMinor).toBe('3600');
    expect((await post(url, body).expect(201)).body.replayed).toBe(true);
    expect(await stockOnHand()).toBe(6);
    await post(url, {
      ...body,
      idempotencyKey: randomUUID(),
      lines: [{ lineNo: 1, quantity: '7' }],
    }).expect(400);
    const rest = (
      await post(url, {
        ...body,
        idempotencyKey: randomUUID(),
        lines: [{ lineNo: 1, quantity: '6' }],
      }).expect(201)
    ).body;
    const bought = (await get(`/retail/purchases/${purchaseId}`).expect(200))
      .body.totalMinor as string;
    expect(BigInt(first.totalMinor) + BigInt(rest.totalMinor)).toBe(
      BigInt(bought),
    );
    expect(await stockOnHand()).toBe(0);
    expect(await recon()).toMatchObject({ inSync: true });
    expect((await get('/retail/purchase-returns').expect(200)).body.total).toBe(
      2,
    );
    await balanced();
  });

  it('handles a lot-tracked item on a credit sale: sales return to the account, purchase return from the lot', async () => {
    const uom = (await get('/inventory/uoms').expect(200)).body.rows[0].id;
    const med = (
      await post('/inventory/items', {
        name: 'Syrup',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom,
        tracking: 'batch',
      }).expect(201)
    ).body.id;
    const customer = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Regular',
        kind: 'customer',
      }).expect(201)
    ).body.id;
    const purchase = (
      await post('/retail/purchases', {
        partyId: vendor,
        supplierBillNo: 'PH/2',
        purchaseDate: '2026-12-10',
        idempotencyKey: randomUUID(),
        lines: [{ itemId: med, quantity: '10', unitCostMinor: '100' }],
      }).expect(201)
    ).body.id;
    const line = (await get(`/retail/purchases/${purchase}`).expect(200)).body
      .lines[0].id;
    await post(`/retail/purchases/${purchase}/receive`, {
      warehouseId: warehouse,
      receiptDate: '2026-12-10',
      idempotencyKey: randomUUID(),
      lines: [
        {
          purchaseLineId: line,
          quantity: '10',
          lots: [{ quantity: '10', lotNo: 'B1' }],
        },
      ],
    }).expect(201);
    const lotId = (
      await get(
        `/inventory/lots/available?itemId=${med}&warehouseId=${warehouse}`,
      ).expect(200)
    ).body[0].lotId as string;
    const sold = (
      await post('/retail/bills', {
        billDate: '2026-12-11',
        partyId: customer,
        idempotencyKey: randomUUID(),
        lines: [{ itemId: med, quantity: '4', unitPriceMinor: '300', lotId }],
      }).expect(201)
    ).body;
    await post(`/retail/sales-returns/source/${sold.id}`, {
      returnDate: '2026-12-12',
      reason: 'damaged',
      idempotencyKey: randomUUID(),
      lines: [{ lineNo: 1, quantity: '1' }],
    }).expect(201);
    expect(await recon()).toMatchObject({ inSync: true });
    await post(`/retail/purchase-returns/source/${purchase}`, {
      returnDate: '2026-12-12',
      reason: 'short dated',
      warehouseId: warehouse,
      idempotencyKey: randomUUID(),
      lines: [{ lineNo: 1, quantity: '2', lotId }],
    }).expect(201);
    expect(await recon()).toMatchObject({ inSync: true });
    const lot = (
      await get(`/inventory/lots?itemId=${med}`).expect(200)
    ).body.rows.find((r: { lotNo: string }) => r.lotNo === 'B1');
    expect(lot.quantity).toMatch(/^5(\.0+)?$/);
    await balanced();
  });
  it('receives phones by IMEI, sells one by scanning its second number and prints both', async () => {
    const [one, two, spare] = [
      '861536030196001',
      '356938035643809',
      '490154203237518',
    ];
    const uom = (await get('/inventory/uoms').expect(200)).body.rows[0].id;
    const phone = (
      await post('/inventory/items', {
        name: 'Handset',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom,
        tracking: 'imei',
      }).expect(201)
    ).body.id as string;
    const purchase = (
      await post('/retail/purchases', {
        partyId: vendor,
        supplierBillNo: 'IMEI-1',
        purchaseDate: '2026-12-11',
        idempotencyKey: randomUUID(),
        lines: [{ itemId: phone, quantity: '2', unitCostMinor: '5000' }],
      }).expect(201)
    ).body.id as string;
    const bought = (await get(`/retail/purchases/${purchase}`).expect(200))
      .body;
    expect(bought.lines[0].tracking).toBe('imei');
    await post(`/retail/purchases/${purchase}/receive`, {
      warehouseId: warehouse,
      receiptDate: '2026-12-11',
      idempotencyKey: randomUUID(),
      lines: [
        {
          purchaseLineId: bought.lines[0].id,
          quantity: '2',
          lots: [
            { quantity: '1', lotNo: one, imei2: two },
            { quantity: '1', lotNo: spare },
          ],
        },
      ],
    }).expect(201);
    const scanned = (
      await get(`/inventory/items/by-code?code=${two}`).expect(200)
    ).body;
    expect(scanned.lot.lotNo).toBe(one);
    const sold = (
      await post('/retail/bills', {
        billDate: '2026-12-11',
        idempotencyKey: randomUUID(),
        lines: [
          {
            itemId: phone,
            quantity: '1',
            unitPriceMinor: '9000',
            taxCodeId: null,
            lotId: scanned.lot.lotId,
          },
        ],
        payments: [{ modeId: cashMode, amountMinor: '9000' }],
      }).expect(201)
    ).body;
    const bill = (await get(`/retail/bills/${sold.id}`).expect(200)).body;
    expect(bill.lines[0]).toMatchObject({ lotNo: one, imei2: two });
    const printed = (await get(`/retail/bills/${sold.id}/escpos`).expect(200))
      .body.data as string;
    const text = Buffer.from(printed, 'base64').toString('latin1');
    expect(text).toContain(one);
    expect(text).toContain(two);
    await get(`/retail/bills/${sold.id}/invoice`).expect(200);
  });
  it('records who did what in retail, failures included, without the values sent', async () => {
    const trail = async (query: string) =>
      (await get(`/audit-trail?limit=200&${query}`).expect(200)).body
        .rows as Array<Record<string, unknown>>;
    await post('/retail/bills', {
      billDate: '2026-12-11',
      idempotencyKey: randomUUID(),
      lines: [],
    }).expect(400);
    // Entries are written after the response, so give them a moment.
    let bills: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 50; i += 1) {
      bills = await trail('entity=retail/bills');
      if (bills.some((b) => b.outcome === 'error')) break;
      await new Promise((done) => setTimeout(done, 100));
    }
    const made = bills.find((b) => b.outcome === 'success')!;
    expect(made).toMatchObject({ action: expect.stringContaining('POST') });
    expect(made.userId).toBeTruthy();
    expect(bills.some((b) => b.outcome === 'error')).toBe(true);
    expect(JSON.stringify(bills)).not.toContain('unitPriceMinor":"');
    for (const entity of [
      'retail/purchases',
      'retail/sales-returns',
      'retail/purchase-returns',
    ])
      expect((await trail(`entity=${entity}`)).length).toBeGreaterThan(0);
  });
});
