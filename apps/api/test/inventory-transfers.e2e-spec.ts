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

describe('Transfers with a goods received note (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
  let w1: string;
  let w2: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const recon = async () =>
    (await get('/inventory/reports/stock-reconciliation').expect(200)).body;
  const level = async (warehouse: string) =>
    (
      (await get('/inventory/reports/stock-on-hand').expect(200)).body
        .rows as Array<{
        warehouseId: string;
        quantity: string;
        valueMinor: string;
      }>
    ).find((r) => r.warehouseId === warehouse);
  const dispatch = (quantity: string, key = randomUUID()) =>
    post('/inventory/transfers', {
      fromWarehouseId: w1,
      toWarehouseId: w2,
      dispatchDate: '2026-12-01',
      idempotencyKey: key,
      lines: [{ itemId: item, quantity }],
    });
  const grn = (
    id: string,
    receivedQty: string,
    shortQty?: string,
    reason?: string,
  ) =>
    post(`/inventory/transfers/${id}/receive`, {
      receiptDate: '2026-12-02',
      reason,
      idempotencyKey: randomUUID(),
      lines: [{ itemId: item, receivedQty, shortQty }],
    });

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
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);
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
    const main = (await get('/org/branches').expect(200)).body.rows[0];
    const other = (
      await post('/org/branches', { code: 'B2', name: 'Second' }).expect(201)
    ).body;
    w1 = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Main store',
        branchId: main.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    w2 = (
      await post('/inventory/warehouses', {
        code: 'W2',
        name: 'Second store',
        branchId: other.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    await post('/inventory/documents/opening', {
      documentDate: '2026-11-30',
      currency: 'INR',
      idempotencyKey: randomUUID(),
      lines: [
        { itemId: item, warehouseId: w1, quantity: '4', unitCostMinor: '100' },
      ],
    }).expect(201);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('dispatches into transit at cost, then books a partial GRN and a shortage, and the books agree throughout', async () => {
    const key = randomUUID();
    const sent = (await dispatch('3', key).expect(201)).body;
    expect(sent.status).toBe('dispatched');
    expect((await dispatch('3', key).expect(201)).body.id).toBe(sent.id);
    expect(await level(w1)).toMatchObject({
      quantity: '1.000',
      valueMinor: '100',
    });
    expect(await recon()).toMatchObject({
      inTransitValueMinor: '300',
      inTransitLedgerMinor: '300',
      inSync: true,
    });

    const first = (await grn(sent.id, '1').expect(200)).body;
    expect(first.status).toBe('partially_received');
    expect(await level(w2)).toMatchObject({
      quantity: '1.000',
      valueMinor: '100',
    });

    // 2 kg still on the way: 1.5 arrive, 0.5 are lost, and a loss needs a reason.
    await grn(sent.id, '1.5', '0.5').expect(400);
    const last = (
      await grn(sent.id, '1.5', '0.5', 'damaged in transit').expect(200)
    ).body;
    expect(last.status).toBe('received');
    expect(last.lines[0]).toMatchObject({
      receivedQty: '2.500',
      shortQty: '0.500',
      inTransitQty: '0.000',
    });
    expect(await level(w2)).toMatchObject({
      quantity: '2.500',
      valueMinor: '250',
    });
    expect(await recon()).toMatchObject({
      inTransitValueMinor: '0',
      inTransitLedgerMinor: '0',
      stockValueMinor: '350',
      ledgerBalanceMinor: '350',
      inSync: true,
    });
    await grn(sent.id, '1').expect(409);
  });

  it('refuses more than is in stock, a repeat of the same warehouse and a reversal of a transfer document', async () => {
    await dispatch('9').expect(409);
    await post('/inventory/transfers', {
      fromWarehouseId: w1,
      toWarehouseId: w1,
      dispatchDate: '2026-12-01',
      idempotencyKey: randomUUID(),
      lines: [{ itemId: item, quantity: '1' }],
    }).expect(400);
    const docs = (await get('/inventory/documents?limit=50').expect(200)).body
      .rows as Array<{ id: string; type: string }>;
    const dispatchDoc = docs.find((d) => d.type === 'transfer_dispatch')!;
    await post(`/inventory/documents/${dispatchDoc.id}/reverse`, {
      documentDate: '2026-12-03',
      idempotencyKey: randomUUID(),
    }).expect(409);
  });

  it('refuses a transfer between branches under different tax registrations', async () => {
    const branches = (await get('/org/branches').expect(200)).body
      .rows as Array<{ id: string; code: string }>;
    const second = branches.find((b) => b.code === 'B2')!;
    await auth(api().patch(`/api/v1/org/branches/${second.id}`))
      .send({ taxRegistrationRef: 'REG-OTHER' })
      .expect(200);
    await dispatch('1').expect(409);
  });
});
