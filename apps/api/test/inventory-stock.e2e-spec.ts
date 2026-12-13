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

describe('Inventory stock: opening, receipt, issue, consumption and count (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
  let main: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1/inventory${url}`)).send(body);
  const doc = (
    quantity: string,
    unitCostMinor?: string,
    key: string = randomUUID(),
  ) => ({
    documentDate: '2026-12-01',
    currency: 'INR',
    idempotencyKey: key,
    lines: [{ itemId: item, warehouseId: main, quantity, unitCostMinor }],
  });
  const onHand = async () =>
    (await get('/inventory/reports/stock-on-hand').expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['inventory'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    const uom = (
      await post('/uoms', { code: 'KG', name: 'Kilogram', qtyScale: 3 }).expect(
        201,
      )
    ).body;
    item = (
      await post('/items', {
        name: 'Flour',
        kind: 'goods',
        isStocked: true,
        baseUomId: uom.id,
      }).expect(201)
    ).body.id;
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    main = (
      await post('/warehouses', {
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

  it('keeps a weighted average, replays a repeated request and refuses to go below zero', async () => {
    await post('/documents/opening', doc('2', '100')).expect(201);
    await post('/documents/opening', doc('1', '100')).expect(409);
    const receipt = doc('2.000', '200');
    const first = (await post('/documents/receipts', receipt).expect(201)).body;
    const again = (await post('/documents/receipts', receipt).expect(201)).body;
    expect(again).toMatchObject({ id: first.id, replayed: true });
    await post('/documents/receipts', {
      ...receipt,
      lines: [{ ...receipt.lines[0], quantity: '3' }],
    }).expect(409);
    // 4 kg worth 600, so 1 kg leaves at 150.
    const issue = (await post('/documents/issues', doc('1')).expect(201)).body;
    expect(
      (await get(`/inventory/documents/${issue.id}`).expect(200)).body.lines,
    ).toMatchObject([{ quantity: '-1.000', valueMinor: '-150' }]);
    await post('/documents/issues', doc('3.001')).expect(409);
    await post('/documents/consumptions', doc('1')).expect(201);
    expect(await onHand()).toMatchObject({
      totalValueMinor: '300',
      rows: [{ quantity: '2.000', valueMinor: '300' }],
    });
  });

  it('reverses a document at its own values, once', async () => {
    const issue = (await post('/documents/issues', doc('2')).expect(201)).body;
    expect((await onHand()).rows).toHaveLength(0);
    const back = { documentDate: '2026-12-02', idempotencyKey: randomUUID() };
    await post(`/documents/${issue.id}/reverse`, back).expect(201);
    await post(`/documents/${issue.id}/reverse`, {
      ...back,
      idempotencyKey: randomUUID(),
    }).expect(409);
    expect((await onHand()).totalValueMinor).toBe('300');
  });

  it('turns a count sheet into one adjustment, refusing a stale sheet', async () => {
    const sheet = (
      await post('/counts', {
        warehouseId: main,
        sheetDate: '2026-12-03',
      }).expect(201)
    ).body;
    expect(sheet.lines).toMatchObject([
      { systemQty: '2.000', countedQty: null },
    ]);
    const count = (countedQty: string) =>
      auth(api().put(`/api/v1/inventory/counts/${sheet.id}/lines`)).send({
        lines: [{ itemId: item, countedQty }],
      });
    await count('1.500').expect(200);
    await post('/documents/receipts', doc('1', '150')).expect(201);
    await post(`/counts/${sheet.id}/post`).expect(409); // stock moved
    const fresh = (await post(`/counts/${sheet.id}/refresh`).expect(200)).body;
    expect(fresh.lines[0]).toMatchObject({
      systemQty: '3.000',
      variance: '-1.500',
    });
    const posted = (await post(`/counts/${sheet.id}/post`).expect(200)).body;
    expect(posted.status).toBe('posted');
    expect((await onHand()).rows[0]).toMatchObject({ quantity: '1.500' });
    await count('9').expect(409);
    const card = (
      await get(
        `/inventory/reports/stock-ledger?itemId=${item}&warehouseId=${main}`,
      ).expect(200)
    ).body;
    expect(card.rows[0]).toMatchObject({
      type: 'adjustment',
      balanceQuantity: '1.500',
    });
  });

  it('cannot be edited behind the service', async () => {
    const tenantDb = app.get(TenantDbService);
    const run = (q: ReturnType<typeof sql>) =>
      tenantDb
        .withTenantDb(
          { id: tenant.tenantId, schemaName: tenant.schemaName },
          (db) => db.execute(q),
        )
        .catch((e: Error & { cause?: Error }) => {
          throw e.cause ?? e;
        });
    await expect(
      run(sql`UPDATE iv_stock_moves SET qty_delta = 1`),
    ).rejects.toThrow('append-only');
    await expect(run(sql`DELETE FROM iv_documents`)).rejects.toThrow(
      'append-only',
    );
  });

  it('sends one of two issues of the last stock away', async () => {
    const both = await Promise.all([
      post('/documents/issues', doc('1')),
      post('/documents/issues', doc('1')),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    await post(`/counts`, {
      warehouseId: main,
      sheetDate: '2026-12-04',
    }).expect(201);
    await auth(api().delete(`/api/v1/inventory/warehouses/${main}`)).expect(
      409,
    );
  });
});
