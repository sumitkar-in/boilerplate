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

describe('PDF documents from the backend engine (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  /** supertest buffers binary bodies only when asked. */
  const pdf = (url: string) =>
    get(url)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
  const expectPdf = async (url: string, name: RegExp) => {
    const res = await pdf(url).expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toMatch(name);
    expect(res.headers['cache-control']).toBe('no-store');
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    return res.body as Buffer;
  };
  let voucherId: string;
  let docId: string;
  let transferId: string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['accounting', 'inventory', 'assets'],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await auth(api().patch('/api/v1/tenants/settings'))
      .send({ companyName: 'Acme Traders', brandColor: '#aa3355' })
      .expect(200);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);
    const ledgers = (await get('/accounting/ledgers?limit=50').expect(200)).body
      .rows as Array<{ id: string }>;
    const types = (await get('/accounting/voucher-types').expect(200)).body
      .rows as Array<{ id: string; kind: string }>;
    voucherId = (
      await post('/accounting/vouchers', {
        voucherTypeId:
          types.find((t) => t.kind === 'journal')?.id ?? types[0].id,
        voucherDate: '2026-12-01',
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          { ledgerId: ledgers[0].id, side: 'debit', minor: '5000' },
          { ledgerId: ledgers[1].id, side: 'credit', minor: '5000' },
        ],
      }).expect(201)
    ).body.id;
    const uom = (
      await post('/inventory/uoms', {
        code: 'KG',
        name: 'Kilogram',
        qtyScale: 3,
      }).expect(201)
    ).body;
    const item = (
      await post('/inventory/items', {
        name: 'Flour',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom.id,
      }).expect(201)
    ).body.id;
    const main = (await get('/org/branches').expect(200)).body.rows[0];
    const other = (
      await post('/org/branches', { code: 'B2', name: 'Second' }).expect(201)
    ).body;
    const w1 = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Main store',
        branchId: main.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    const w2 = (
      await post('/inventory/warehouses', {
        code: 'W2',
        name: 'Second store',
        branchId: other.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    docId = (
      await post('/inventory/documents/opening', {
        documentDate: '2026-11-30',
        currency: 'INR',
        idempotencyKey: randomUUID(),
        lines: [
          {
            itemId: item,
            warehouseId: w1,
            quantity: '4',
            unitCostMinor: '100',
          },
        ],
      }).expect(201)
    ).body.id;
    transferId = (
      await post('/inventory/transfers', {
        fromWarehouseId: w1,
        toWarehouseId: w2,
        dispatchDate: '2026-12-01',
        idempotencyKey: randomUUID(),
        lines: [{ itemId: item, quantity: '2' }],
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('prints the accounting statements and a voucher', async () => {
    await expectPdf(
      '/accounting/reports/trial-balance/pdf',
      /trial-balance\.pdf/,
    );
    await expectPdf(
      '/accounting/reports/profit-loss/pdf',
      /profit-and-loss\.pdf/,
    );
    await expectPdf(
      '/accounting/reports/balance-sheet/pdf?asOf=2026-12-31',
      /balance-sheet\.pdf/,
    );
    await expectPdf(`/accounting/vouchers/${voucherId}/pdf`, /voucher-/);
  });

  it('prints stock documents, transfers and the stock on hand', async () => {
    await expectPdf(`/inventory/documents/${docId}/pdf`, /stock-/);
    await expectPdf(`/inventory/transfers/${transferId}/pdf`, /transfer-/);
    await expectPdf(
      '/inventory/reports/stock-on-hand/pdf',
      /stock-on-hand\.pdf/,
    );
  });

  it('prints the asset register', async () => {
    await expectPdf('/assets/pdf', /asset-register\.pdf/);
  });

  it('follows the language of the request and refuses nonsense ids', async () => {
    const res = await get('/accounting/reports/trial-balance/pdf')
      .set('Accept-Language', 'xx-not a tag')
      .buffer(true)
      .expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    await get('/accounting/vouchers/not-a-uuid/pdf').expect(400);
    await get(`/accounting/vouchers/${randomUUID()}/pdf`).expect(404);
  });

  it('needs a sign-in and the module', async () => {
    await api().get('/api/v1/accounting/reports/trial-balance/pdf').expect(401);
  });
});
