import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { RecurringService } from '../src/modules/sales/recurring.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const DATE = new Date().toISOString().slice(0, 10);

describe('Sales documents and recurring invoices (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
  let customer: string;
  let vendor: string;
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
  const convert = (id: string, to: string, more: object = {}) =>
    post(`/sales/documents/${id}/convert`, { to, date: DATE, ...more });
  const count = async (url: string) =>
    (await get(url).expect(200)).body.total as number;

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
    vendor = await party('V001', 'vendor');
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

  it('prepares a quotation without posting, prints it and bills it once', async () => {
    const quote = (
      await document('quotation', { partyId: customer }).expect(201)
    ).body;
    expect(quote).toMatchObject({ totalMinor: '1000', status: 'open' });
    expect(await count('/retail/bills')).toBe(0);
    await get(`/sales/documents/${quote.id}/pdf`).expect(200);
    const payments = [{ modeId: cash, amountMinor: '1000' }];
    const two = await Promise.all(
      [1, 2].map(() => convert(quote.id, 'bill', { payments })),
    );
    expect(two.filter((r) => r.status === 200).length).toBeGreaterThan(0);
    expect(await count('/retail/bills')).toBe(1);
    await convert(quote.id, 'sales_order').expect(409);
    await post(`/sales/documents/${quote.id}/cancel`).expect(409);
  });

  it('moves a quotation to an order and a challan, and refuses a wrong step', async () => {
    const quote = (await document('quotation').expect(201)).body;
    await convert(quote.id, 'purchase').expect(400);
    const order = (await convert(quote.id, 'sales_order').expect(200)).body;
    const challan = (await convert(order.id, 'delivery_challan').expect(200))
      .body;
    expect(challan.number).toMatch(/^DC-/);
    expect(
      (await get('/sales/documents?kind=sales_order').expect(200)).body.total,
    ).toBe(1);
  });

  it('leaves the document open when billing it fails', async () => {
    const quote = (await document('quotation').expect(201)).body;
    await convert(quote.id, 'bill').expect(400);
    expect(
      (await get(`/sales/documents/${quote.id}`).expect(200)).body.status,
    ).toBe('open');
  });

  it('turns a purchase order into a purchase', async () => {
    await put(`/accounting/parties/${vendor}/tax-profile`, {
      jurisdictionCode: 'ST-A',
    });
    const goods = (
      await post('/inventory/items', {
        name: 'Stock item',
        kind: 'goods',
        isStocked: true,
        baseUomId: (await get('/inventory/uoms').expect(200)).body.rows[0].id,
      }).expect(201)
    ).body.id;
    const order = (
      await post('/sales/documents', {
        kind: 'purchase_order',
        documentDate: DATE,
        partyId: vendor,
        lines: [
          {
            itemId: goods,
            quantity: '3',
            unitPriceMinor: '200',
            taxCodeId: null,
          },
        ],
      }).expect(201)
    ).body;
    await convert(order.id, 'purchase').expect(400);
    await convert(order.id, 'purchase', { supplierBillNo: 'S-1' }).expect(200);
    expect(await count('/retail/purchases')).toBe(1);
  });

  it('raises each recurring invoice once, however often the sweep runs', async () => {
    const before = await count('/retail/bills');
    const start = new Date(Date.now() - 8 * 86400000)
      .toISOString()
      .slice(0, 10);
    const schedule = (
      await post('/sales/recurring', {
        name: 'Weekly visit',
        partyId: customer,
        frequency: 'weekly',
        startDate: start,
        lines: lines(),
      }).expect(201)
    ).body;
    const sweep = () =>
      app.get(RecurringService).runDue(
        {
          id: tenant.tenantId,
          slug: tenant.slug,
          schemaName: tenant.schemaName,
        },
        DATE,
      );
    await sweep();
    await sweep();
    const [after] = (await get('/sales/recurring').expect(200)).body;
    expect(after).toMatchObject({
      id: schedule.id,
      runs: 2,
      lastError: null,
    });
    expect(await count('/retail/bills')).toBe(before + 2);
  });

  it("hides another branch's documents from a limited user", async () => {
    const branch = async (code: string) =>
      (await post('/org/branches', { code, name: code }).expect(201)).body
        .id as string;
    const [mine, theirs] = [await branch('BR-A'), await branch('BR-B')];
    const hidden = (
      await document('quotation', { branchId: theirs }).expect(201)
    ).body;
    const email = `member-${tenant.slug}@e2e.test`;
    const password = 'E2eMemberPassw0rd!';
    await post('/auth/users', { email, role: 'member', password }).expect(201);
    const login = async () =>
      (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', tenant.slug)
          .send({ email, password })
          .expect(201)
      ).body.accessToken as string;
    const id = JSON.parse(
      Buffer.from((await login()).split('.')[1], 'base64url').toString(),
    ).sub as string;
    await put(`/org/users/${id}/branches`, { branchIds: [mine] }).expect(200);
    const member = await login();
    const asMember = (url: string) =>
      api()
        .get(`/api/v1${url}`)
        .set('x-tenant-id', tenant.slug)
        .set('Authorization', `Bearer ${member}`);
    await asMember(`/sales/documents/${hidden.id}`).expect(404);
    const list = await asMember('/sales/documents?kind=quotation').expect(200);
    expect(
      (list.body.rows as Array<{ id: string }>).map((r) => r.id),
    ).not.toContain(hidden.id);
  });

  it('queues a document by email', async () => {
    const quote = (await document('quotation').expect(201)).body;
    await post(`/sales/documents/${quote.id}/email`, {
      to: `buyer-${randomUUID().slice(0, 8)}@e2e.test`,
    }).expect(202);
  });
});
