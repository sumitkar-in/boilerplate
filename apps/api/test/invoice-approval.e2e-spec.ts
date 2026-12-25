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

const DATE = new Date().toISOString().slice(0, 10);

describe('Invoice approval (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
  let customer: string;
  let cash: string;
  const api = () => request(app.getHttpServer());
  const as = (r: request.Test) =>
    r.set('x-tenant-id', tenant.slug).set('Authorization', `Bearer ${token}`);
  const get = (url: string) => as(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    as(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    as(api().put(`/api/v1${url}`)).send(body);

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
  const lines = () => [
    { itemId: item, quantity: '2', unitPriceMinor: '500', taxCodeId: null },
  ];
  const document = (kind: string, more: object = {}) =>
    post('/sales/documents', {
      kind,
      documentDate: DATE,
      lines: lines(),
      ...more,
    });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['accounting', 'inventory', 'retail', 'sales', 'notifications'],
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
        code: 'EA',
        name: 'Each',
        qtyScale: 0,
      }).expect(201)
    ).body;
    item = (
      await post('/inventory/items', {
        name: 'Service visit',
        kind: 'service',
        isStocked: false,
        baseUomId: uom.id,
      }).expect(201)
    ).body.id;
    const warehouse = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Shop',
        isDefault: true,
        branchId: (await get('/org/branches').expect(200)).body.rows[0].id,
      }).expect(201)
    ).body.id;
    const party = async (code: string, kind: string) =>
      (
        await post('/accounting/parties', { code, name: code, kind }).expect(
          201,
        )
      ).body.id as string;
    customer = await party('C001', 'customer');
    await put('/retail/settings', {
      salesLedgerId: await ledger('SALES', 'income', 'Sales'),
      defaultWarehouseId: warehouse,
    }).expect(200);
    cash = (
      await post('/retail/payment-modes', {
        code: 'CASH',
        name: 'Cash',
        ledgerId: await ledger('CASH', 'asset', 'Cash'),
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const bearer = (r: request.Test, t: string) =>
    r.set('x-tenant-id', tenant.slug).set('Authorization', `Bearer ${t}`);

  it('holds a large bill until someone else approves the document, and again after an edit', async () => {
    const email = `clerk-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eClerkPassw0rd!',
    }).expect(201);
    const clerk = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2eClerkPassw0rd!' })
        .expect(201)
    ).body.accessToken as string;
    const asClerk = (url: string, more: object = {}) =>
      bearer(api().post(`/api/v1${url}`), clerk).send(more);
    await put('/retail/settings', { approvalAboveMinor: '1000' }).expect(200);
    const bill = {
      billDate: DATE,
      lines: lines(),
      payments: [{ modeId: cash, amountMinor: '1000' }],
    };
    // At the limit the counter cannot go round the approval.
    await asClerk('/retail/bills', {
      ...bill,
      idempotencyKey: randomUUID(),
    }).expect(403);

    const quote = (
      await document('quotation', { partyId: customer }).expect(201)
    ).body as { id: string };
    const submit = async () =>
      (await asClerk(`/sales/documents/${quote.id}/submit`).expect(200))
        .body as { approval: string; approvalRequestId: string };
    const sent = await submit();
    expect(sent.approval).toBe('pending');
    await asClerk(`/sales/documents/${quote.id}/submit`).expect(409);
    await asClerk(
      `/approvals/requests/${sent.approvalRequestId}/approve`,
    ).expect(403);
    await post(`/approvals/requests/${sent.approvalRequestId}/approve`).expect(
      200,
    );
    expect(
      (await get(`/sales/documents/${quote.id}`).expect(200)).body.approval,
    ).toBe('approved');

    // Changing what was approved puts it back to needing approval.
    await put(`/sales/documents/${quote.id}`, {
      documentDate: DATE,
      partyId: customer,
      lines: [{ ...lines()[0], quantity: '3' }],
    }).expect(200);
    expect(
      (await get(`/sales/documents/${quote.id}`).expect(200)).body.approval,
    ).toBe('needed');
    await put('/retail/settings', { approvalAboveMinor: null }).expect(200);
    await asClerk('/retail/bills', {
      ...bill,
      idempotencyKey: randomUUID(),
    }).expect(201);
  });
});
