import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Retail: a tenant with the default chart can bill with no setup (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);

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
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('makes cash and card payment modes, the sales ledger and the default warehouse on first use', async () => {
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const warehouse = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Shop',
        branchId: branch.id,
        isDefault: true,
      }).expect(201)
    ).body.id;
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      code: string;
      ledgerId: string;
    }>;
    expect(modes.map((m) => m.code).sort()).toEqual(['CARD', 'CASH']);
    expect(modes.every((m) => m.ledgerId)).toBe(true);
    // Asking again adds nothing.
    expect((await get('/retail/payment-modes').expect(200)).body).toHaveLength(
      2,
    );
    const settings = (await get('/retail/settings').expect(200)).body;
    expect(settings.salesLedgerId).toBeTruthy();
    expect(settings.defaultWarehouseId).toBe(warehouse);
  });

  it('maps every built-in ledger role of the default chart when the settings are read', async () => {
    const maps = (await get('/accounting/settings/maps').expect(200)).body as {
      systemLedgers: Array<{ role: string }>;
    };
    const roles = maps.systemLedgers.map((r) => r.role);
    for (const role of [
      'inventory',
      'stock_received_not_billed',
      'cost_of_goods_sold',
      'stock_consumption',
      'stock_adjustment',
      'stock_in_transit',
    ])
      expect(roles).toContain(role);
  });
});
