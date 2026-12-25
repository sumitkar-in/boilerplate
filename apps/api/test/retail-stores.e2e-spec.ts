import { INestApplication } from '@nestjs/common';
import { createHmac, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { TaxDocumentsService } from '../src/modules/accounting';
import { FeatureFlagsService } from '../src/core/feature-flags/feature-flags.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const TODAY = new Date().toISOString().slice(0, 10);
const SECRET = 'shop-signing-secret-0001';

describe('Retail: orders from online shops (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let shopify: string;
  let woo: string;
  let mode: string;
  let item: string;
  let bank: string;
  let path: string;

  const api = () => request(app.getHttpServer());
  const as = (r: request.Test, t = tenant, tk = token) =>
    r.set('x-tenant-id', t.slug).set('Authorization', `Bearer ${tk}`);
  const get = (url: string) => as(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    as(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    as(api().put(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    as(api().patch(`/api/v1${url}`)).send(body);
  const login = async (t: TestTenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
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

  /** Posts the bytes as a shop would: no login, signed with the shared secret. */
  const deliver = (
    connection: string,
    header: string,
    body: string,
    { secret = SECRET, slug = tenant.slug } = {},
  ) =>
    api()
      .post(`/api/v1/retail/store-hooks/${slug}/${connection}`)
      .set('content-type', 'application/json')
      .set(header, createHmac('sha256', secret).update(body).digest('base64'))
      .send(body);
  const fromShopify = (order: object) =>
    deliver(shopify, 'x-shopify-hmac-sha256', JSON.stringify(order));
  const fromWoo = (order: object) =>
    deliver(woo, 'x-wc-webhook-signature', JSON.stringify(order));

  let next = 1000;
  const order = (more: object = {}, line: object = {}) => ({
    id: ++next,
    name: `#${next}`,
    created_at: `${TODAY}T10:00:00+05:30`,
    updated_at: `${TODAY}T10:00:00+05:30`,
    currency: 'INR',
    total_price: '118.00',
    taxes_included: false,
    financial_status: 'paid',
    shipping_address: { country_code: 'IN', province_code: 'MH' },
    line_items: [{ sku: 'pen', quantity: 1, price: '100.00', ...line }],
    ...more,
  });
  const find = async (number: string) =>
    (
      (
        await get(
          `/retail/stores/orders?search=${encodeURIComponent(number)}`,
        ).expect(200)
      ).body.rows as Array<{
        id: string;
        number: string;
        status: string;
        problem: string | null;
        billId: string | null;
      }>
    ).find((r) => r.number === number)!;
  /** Wrapped, so that awaiting the lookup does not already send the request. */
  const raise = async (number: string) => {
    const { id } = await find(number);
    return { send: () => post(`/retail/stores/orders/${id}/bill`) };
  };
  const billOf = async (number: string) =>
    (await get(`/retail/bills/${(await find(number)).billId}`).expect(200))
      .body;
  const received = async (o: { name: string }) => {
    await fromShopify(o).expect(200);
    return o.name;
  };

  beforeAll(async () => {
    app = await createTestApp();
    const features = ['accounting', 'inventory', 'retail'];
    tenant = await provisionTestTenant({ features });
    other = await provisionTestTenant({ features });
    token = await login(tenant);
    otherToken = await login(other);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/accounting/tax/presets/install').expect(201);
    await put('/accounting/tax/settings', {
      country: 'IN',
      jurisdictionCode: '27',
    }).expect(200);
    const taxCodeId = (
      (await get('/accounting/tax-codes?limit=50').expect(200)).body
        .rows as Array<{ id: string; rateClass: string }>
    ).find((c) => c.rateClass === 'standard')!.id;
    const uom = (
      await post('/inventory/uoms', {
        code: 'EA',
        name: 'Each',
        qtyScale: 0,
      }).expect(201)
    ).body.id;
    item = (
      await post('/inventory/items', {
        name: 'Pen',
        sku: 'PEN',
        kind: 'goods',
        isStocked: false,
        baseUomId: uom,
        taxCodeId,
      }).expect(201)
    ).body.id;
    bank = await ledger('SHOPBANK', 'asset', 'Cash');
    await put('/retail/settings', {
      salesLedgerId: await ledger('SALES', 'income', 'Sales'),
      defaultWarehouseId: (
        await post('/inventory/warehouses', {
          code: 'W1',
          name: 'Store',
          branchId: (
            await post('/org/branches', { code: 'A', name: 'Alpha' }).expect(
              201,
            )
          ).body.id,
          isDefault: true,
        }).expect(201)
      ).body.id,
    }).expect(200);
    mode = (
      await post('/retail/payment-modes', {
        code: 'ONLINE',
        name: 'Online',
        kind: 'bank',
        ledgerId: bank,
      }).expect(201)
    ).body.id;
    const shop = async (provider: string, name: string) =>
      (
        await post('/retail/stores', {
          provider,
          name,
          secret: SECRET,
          modeId: mode,
        }).expect(201)
      ).body.id as string;
    shopify = await shop('shopify', 'Web shop');
    woo = await shop('woocommerce', 'Blog shop');
    path = (await get('/retail/stores').expect(200)).body.path;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('never gives the secret back and names the delivery address', async () => {
    const { body } = await get('/retail/stores').expect(200);
    expect(path).toBe(`/retail/store-hooks/${tenant.slug}`);
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('refuses what is not signed by this shop for this tenant', async () => {
    const body = JSON.stringify(order());
    const header = 'x-shopify-hmac-sha256';
    await deliver(shopify, header, body, {
      secret: 'wrong-secret-000001',
    }).expect(401);
    await api()
      .post(`/api/v1/retail/store-hooks/${tenant.slug}/${shopify}`)
      .set('content-type', 'application/json')
      .set(header, createHmac('sha256', SECRET).update(body).digest('base64'))
      .send(body.replace('100.00', '900.00'))
      .expect(401);
    await deliver(shopify, header, body, { slug: other.slug }).expect(401);
    await deliver(randomUUID(), header, body).expect(401);
    await deliver(shopify, header, 'x'.repeat(2_000_000)).expect(413);
    await api()
      .post(`/api/v1/retail/store-hooks/${tenant.slug}/${woo}`)
      .set('content-type', 'application/x-www-form-urlencoded')
      .send('webhook_id=7')
      .expect(200);
  });

  it('bills a paid order once, however often it is sent or asked for', async () => {
    const o = order();
    await received(o);
    await received(o);
    const [one, two] = await Promise.all([
      (await raise(o.name)).send(),
      (await raise(o.name)).send(),
    ]);
    expect([one.status, two.status]).toContain(200);
    expect((await find(o.name)).status).toBe('billed');
    const bill = await billOf(o.name);
    expect(bill.totalMinor).toBe('11800');
    const bills = (await get('/retail/bills?limit=100').expect(200)).body.rows;
    expect(bills.filter((b: { id: string }) => b.id === bill.id)).toHaveLength(
      1,
    );
    expect(bills).toHaveLength(1);
  });

  it('taxes by where the goods go', async () => {
    const near = await received(order());
    const far = await received(
      order({
        shipping_address: { country_code: 'IN', province_code: 'KA' },
      }),
    );
    await (await raise(near)).send().expect(200);
    await (await raise(far)).send().expect(200);
    expect((await billOf(near)).invoiceSnapshot.placeOfSupply).toBe('27');
    expect((await billOf(far)).invoiceSnapshot.placeOfSupply).toBe('29');
    const abroad = await received(
      order({ shipping_address: { country_code: 'US', province_code: 'NY' } }),
    );
    await (await raise(abroad)).send().expect(400);
    expect((await find(abroad)).problem).toMatch(/this country/);
  });

  it('takes goods back under the tax and state they were sold in', async () => {
    const credit = async (province_code: string) => {
      const o = await received(
        order({ shipping_address: { country_code: 'IN', province_code } }),
      );
      await (await raise(o)).send().expect(200);
      const billId = (await find(o)).billId!;
      const back = await post(`/retail/sales-returns/source/${billId}`, {
        returnDate: TODAY,
        reason: 'sent back',
        idempotencyKey: randomUUID(),
        lines: [{ lineNo: 1, quantity: '1' }],
        refunds: [{ modeId: mode, amountMinor: '11800' }],
      }).expect(201);
      const row = (
        await get(`/retail/sales-returns/${back.body.id}`).expect(200)
      ).body;
      const tax = await app
        .get(TaxDocumentsService)
        .of(
          { schemaName: tenant.schemaName } as TenantContext,
          row.voucherId as string,
        );
      return {
        place: tax.document.placeOfSupply,
        parts: (row.taxLines as Array<{ component: string }>)
          .map((l) => l.component)
          .sort(),
      };
    };
    const near = await credit('MH');
    const far = await credit('TG');
    expect([near.place, far.place]).toEqual(['27', '36']);
    expect(near.parts).toHaveLength(2);
    expect(far.parts).toHaveLength(1);
  });

  it('refuses to replace a bill raised from an online order', async () => {
    const o = await received(order());
    await (await raise(o)).send().expect(200);
    const line = { itemId: item, quantity: '1', unitPriceMinor: '10000' };
    const res = await post('/retail/bills', {
      billDate: TODAY,
      lines: [line],
      replacesBillId: (await find(o)).billId,
      payments: [{ modeId: mode, amountMinor: '11800' }],
      idempotencyKey: randomUUID(),
    }).expect(409);
    expect(res.body.message).toMatch(/online order/);
  });

  it('keeps tax-inclusive amounts that do not divide, and coupons', async () => {
    const o = await received(
      order(
        { taxes_included: true, total_price: '90.00' },
        {
          quantity: 3,
          price: '33.34',
          discount_allocations: [{ amount: '10.02' }],
        },
      ),
    );
    await (await raise(o)).send().expect(200);
    expect((await billOf(o)).totalMinor).toBe('9000');
  });

  it('holds what it cannot bill and says why', async () => {
    const unknown = await received(order({}, { sku: 'NOPE' }));
    await (await raise(unknown)).send().expect(400);
    expect((await find(unknown)).problem).toMatch(/SKU NOPE/);
    const short = await received(order({ total_price: '120.00' }));
    await (await raise(short)).send().expect(400);
    expect((await find(short)).problem).toMatch(/would total/);
    const unpaid = await received(order({ financial_status: 'pending' }));
    expect((await find(unpaid)).status).toBe('unpaid');
    await (await raise(unpaid)).send().expect(409);
  });

  it('waits for the money on cash on delivery and after a failed payment', async () => {
    const o = {
      id: 501,
      number: 'W501',
      date_created: `${TODAY}T10:00:00`,
      date_modified_gmt: `${TODAY}T04:30:00`,
      currency: 'INR',
      total: '118.00',
      status: 'processing',
      payment_method: 'cod',
      shipping: { country: 'IN', state: 'MH' },
      line_items: [
        { sku: 'PEN', quantity: 1, subtotal: '100.00', total: '100.00' },
      ],
    };
    await fromWoo(o).expect(200);
    expect((await find('W501')).status).toBe('unpaid');
    await fromWoo({ ...o, status: 'failed' }).expect(200);
    await fromWoo({ ...o, status: 'completed' }).expect(200);
    expect((await find('W501')).status).toBe('ready');
    await (await raise('W501')).send().expect(200);
  });

  it('follows a cancelled order the buyer then pays for', async () => {
    const o = order({ financial_status: 'pending' });
    await received({ ...o, cancelled_at: `${TODAY}T10:30:00+05:30` });
    expect((await find(o.name)).status).toBe('cancelled');
    await received({
      ...o,
      financial_status: 'paid',
      updated_at: `${TODAY}T11:00:00+05:30`,
    });
    expect((await find(o.name)).status).toBe('ready');
  });

  it('ignores an older delivery and flags what is cancelled after billing', async () => {
    const o = order();
    await received(o);
    await received({
      ...o,
      updated_at: `${TODAY}T09:00:00+05:30`,
      total_price: '1.00',
    });
    await (await raise(o.name)).send().expect(200);
    await received({ ...o, cancelled_at: `${TODAY}T11:00:00+05:30` });
    expect((await find(o.name)).status).toBe('return_needed');
    const filtered = (
      await get('/retail/stores/orders?status=return_needed').expect(200)
    ).body;
    expect(filtered.total).toBe(1);
    await post(`/retail/bills/${(await find(o.name)).billId}/return`, {
      returnDate: TODAY,
      reason: 'cancelled in the shop',
      idempotencyKey: randomUUID(),
    }).expect(200);
    expect((await find(o.name)).status).toBe('billed');
    expect(
      (await get('/retail/stores/orders?status=return_needed').expect(200)).body
        .total,
    ).toBe(0);
  });

  it('shows a member only the shops of their branches', async () => {
    const branch = async (code: string) =>
      (await post('/org/branches', { code, name: code }).expect(201)).body
        .id as string;
    const [mine, theirs] = [await branch('MINE'), await branch('THEIRS')];
    await patch(`/retail/stores/${woo}`, { branchId: theirs }).expect(200);
    const email = `member-${tenant.slug}@e2e.test`;
    const password = 'E2eMemberPassw0rd!';
    await post('/auth/users', { email, role: 'member', password }).expect(201);
    const member = await login({
      ...tenant,
      ownerEmail: email,
      ownerPassword: password,
    });
    const id = JSON.parse(
      Buffer.from(member.split('.')[1], 'base64url').toString(),
    ).sub as string;
    await put(`/org/users/${id}/branches`, { branchIds: [mine] }).expect(200);
    const hidden = await find('W501');
    const seen = await as(
      api().get('/api/v1/retail/stores/orders?limit=100'),
      tenant,
      member,
    ).expect(200);
    expect(
      (seen.body.rows as Array<{ number: string }>).map((r) => r.number),
    ).not.toContain('W501');
    await as(
      api().post(`/api/v1/retail/stores/orders/${hidden.id}/ignore`),
      tenant,
      member,
    ).expect(404);
  });

  it('keeps each tenant to its own shops and orders', async () => {
    const mine = await find(
      (await get('/retail/stores/orders?limit=1').expect(200)).body.rows[0]
        .number,
    );
    const theirs = (url: string) =>
      as(api().get(`/api/v1${url}`), other, otherToken);
    expect((await theirs('/retail/stores').expect(200)).body.rows).toEqual([]);
    expect((await theirs('/retail/stores/orders').expect(200)).body.total).toBe(
      0,
    );
    await as(
      api().post(`/api/v1/retail/stores/orders/${mine.id}/bill`),
      other,
      otherToken,
    ).expect(404);
  });

  it('stops listening when the shop or the module is switched off', async () => {
    await patch(`/retail/stores/${shopify}`, { isActive: false }).expect(200);
    await fromShopify(order()).expect(401);
    await patch(`/retail/stores/${shopify}`, { isActive: true }).expect(200);
    await patch(`/retail/stores/${shopify}`, {}).expect(400);
    await patch(`/retail/stores/${shopify}`, { modeId: null }).expect(400);
    await patch(`/retail/stores/${shopify}`, { name: null }).expect(400);
    jest
      .spyOn(app.get(FeatureFlagsService), 'isEnabled')
      .mockResolvedValue(false);
    await fromShopify(order()).expect(404);
    jest.restoreAllMocks();
  });
});
