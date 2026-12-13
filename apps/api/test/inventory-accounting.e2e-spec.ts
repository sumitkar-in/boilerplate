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

describe('Stock journals into Accounting (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
  let main: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const doc = (date: string, quantity: string, unitCostMinor?: string) => ({
    documentDate: date,
    currency: 'INR',
    idempotencyKey: randomUUID(),
    lines: [{ itemId: item, warehouseId: main, quantity, unitCostMinor }],
  });
  const recon = async () =>
    (await get('/inventory/reports/stock-reconciliation').expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['inventory', 'accounting'],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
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
    main = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Main store',
        branchId: branch.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses to post stock until the books are set up, and leaves no stock behind', async () => {
    await post(
      '/inventory/documents/receipts',
      doc('2026-12-01', '1', '100'),
    ).expect(409);
    expect(
      (await get('/inventory/reports/stock-on-hand').expect(200)).body.rows,
    ).toHaveLength(0);
  });

  it('journals each document, keeps stock equal to the inventory ledger and mirrors a reversal', async () => {
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);

    await post(
      '/inventory/documents/opening',
      doc('2026-12-01', '2', '100'),
    ).expect(201);
    const receipt = (
      await post(
        '/inventory/documents/receipts',
        doc('2026-12-01', '2', '200'),
      ).expect(201)
    ).body;
    expect(await recon()).toMatchObject({
      linked: true,
      stockValueMinor: '600',
      ledgerBalanceMinor: '600',
      inSync: true,
    });
    const issue = (
      await post('/inventory/documents/issues', doc('2026-12-02', '1')).expect(
        201,
      )
    ).body;
    expect(await recon()).toMatchObject({
      stockValueMinor: '450',
      inSync: true,
    });

    // A reversal is the mirror journal: the issue back first, then the receipt.
    await post(`/inventory/documents/${issue.id}/reverse`, {
      documentDate: '2026-12-03',
      idempotencyKey: randomUUID(),
    }).expect(201);
    expect(await recon()).toMatchObject({
      stockValueMinor: '600',
      inSync: true,
    });
    await post(`/inventory/documents/${receipt.id}/reverse`, {
      documentDate: '2026-12-03',
      idempotencyKey: randomUUID(),
    }).expect(201);
    expect(await recon()).toMatchObject({
      stockValueMinor: '200',
      inSync: true,
    });
  });

  it('respects a locked period: the stock document is refused and rolled back', async () => {
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-12-05',
      reason: 'December closed',
    }).expect(200);
    await post(
      '/inventory/documents/receipts',
      doc('2026-12-04', '1', '100'),
    ).expect(409);
    expect(await recon()).toMatchObject({
      stockValueMinor: '200',
      inSync: true,
    });
  });
});
