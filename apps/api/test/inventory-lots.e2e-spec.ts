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

describe('Inventory lots: batch, serial and IMEI tracking (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let uomId: string;
  let main: string;
  let batchItem: string;
  let serialItem: string;
  let imeiItem: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1/inventory${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1/inventory${url}`)).send(body);
  const makeItem = (name: string, extra: object) =>
    post('/items', {
      name,
      kind: 'goods',
      isStocked: true,
      baseUomId: uomId,
      ...extra,
    });
  const line = (itemId: string, quantity: string, extra: object = {}) => ({
    itemId,
    warehouseId: main,
    quantity,
    ...extra,
  });
  const doc = (lines: object[], key: string = randomUUID()) => ({
    documentDate: '2026-12-01',
    currency: 'INR',
    idempotencyKey: key,
    lines,
  });
  const q = async (query: ReturnType<typeof sql>) =>
    (
      await app
        .get(TenantDbService)
        .withTenantDb(
          { id: tenant.tenantId, schemaName: tenant.schemaName },
          (db) => db.execute(query),
        )
    ).rows as Array<Record<string, string>>;
  const lotLevel = async (itemId: string, lotNo: string) =>
    (
      await q(
        sql`SELECT l.qty_on_hand, l.value_minor FROM iv_lot_levels l JOIN iv_lots t ON t.id = l.lot_id
            WHERE t.item_id = ${itemId} AND t.lot_no = ${lotNo}`,
      )
    )[0];
  const itemLevel = async (itemId: string) =>
    (
      await q(
        sql`SELECT qty_on_hand, value_minor FROM iv_stock_levels WHERE item_id = ${itemId}`,
      )
    )[0];
  const lotId = async (itemId: string, lotNo: string) =>
    (
      await q(
        sql`SELECT id FROM iv_lots WHERE item_id = ${itemId} AND lot_no = ${lotNo}`,
      )
    )[0].id;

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
    uomId = (
      await post('/uoms', { code: 'PC', name: 'Piece', qtyScale: 0 }).expect(
        201,
      )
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

  it('keeps prices and tracking on the item and refuses impossible combinations', async () => {
    batchItem = (
      await makeItem('Paracetamol', {
        tracking: 'batch',
        hasExpiry: true,
        purchasePriceMinor: '100',
        salePriceMinor: '150',
      }).expect(201)
    ).body.id;
    const row = (await get(`/inventory/items/${batchItem}`).expect(200)).body;
    expect(row).toMatchObject({
      tracking: 'batch',
      hasExpiry: true,
      purchasePriceMinor: '100',
      salePriceMinor: '150',
    });
    await makeItem('Bad serial', {
      tracking: 'serial',
      hasExpiry: true,
    }).expect(400);
    await post('/items', {
      name: 'Not stocked',
      kind: 'goods',
      isStocked: false,
      baseUomId: uomId,
      tracking: 'batch',
    }).expect(400);
    serialItem = (await makeItem('Laptop', { tracking: 'serial' }).expect(201))
      .body.id;
    imeiItem = (await makeItem('Phone', { tracking: 'imei' }).expect(201)).body
      .id;
  });

  it('receives a batch into lots, values an issue at the lot cost and keeps the item level in step', async () => {
    // A tracked line must name its lot, and an expiry item needs an expiry date.
    await post(
      '/documents/receipts',
      doc([line(batchItem, '10', { unitCostMinor: '100' })]),
    ).expect(400);
    await post(
      '/documents/receipts',
      doc([
        line(batchItem, '10', { unitCostMinor: '100', lot: { lotNo: 'B1' } }),
      ]),
    ).expect(400);
    await post(
      '/documents/receipts',
      doc([
        line(batchItem, '10', {
          unitCostMinor: '100',
          lot: { lotNo: 'B1', expiryDate: '2027-01-31', salePriceMinor: '160' },
        }),
        line(batchItem, '5', {
          unitCostMinor: '200',
          lot: { lotNo: 'B2', expiryDate: '2027-06-30' },
        }),
      ]),
    ).expect(201);
    expect(await lotLevel(batchItem, 'B1')).toMatchObject({
      qty_on_hand: '10',
      value_minor: '1000',
    });
    expect(await lotLevel(batchItem, 'B2')).toMatchObject({
      qty_on_hand: '5',
      value_minor: '1000',
    });
    expect(await itemLevel(batchItem)).toMatchObject({
      qty_on_hand: '15',
      value_minor: '2000',
    });

    // The same batch with another expiry is refused; topping it up at the same expiry is fine.
    await post(
      '/documents/receipts',
      doc([
        line(batchItem, '1', {
          unitCostMinor: '100',
          lot: { lotNo: 'b1', expiryDate: '2027-02-28' },
        }),
      ]),
    ).expect(409);

    const b1 = await lotId(batchItem, 'B1');
    const b2 = await lotId(batchItem, 'B2');
    // Out of B1 at B1's own cost (100), though the item average is 133.
    const issue = await post(
      '/documents/issues',
      doc([line(batchItem, '4', { lotId: b1 })]),
    ).expect(201);
    expect(await lotLevel(batchItem, 'B1')).toMatchObject({
      qty_on_hand: '6',
      value_minor: '600',
    });
    expect(await itemLevel(batchItem)).toMatchObject({
      qty_on_hand: '11',
      value_minor: '1600',
    });
    // The item has enough in all, but not in that lot.
    await post(
      '/documents/issues',
      doc([line(batchItem, '8', { lotId: b2 })]),
    ).expect(409);
    // Stock going out must name an existing lot, not describe a new one.
    await post(
      '/documents/issues',
      doc([
        line(batchItem, '1', {
          lot: { lotNo: 'B1', expiryDate: '2027-01-31' },
        }),
      ]),
    ).expect(400);

    // A reversal puts the units back in the same lot at the same value.
    await post(`/documents/${issue.body.id}/reverse`, {
      documentDate: '2026-12-02',
      idempotencyKey: randomUUID(),
    }).expect(201);
    expect(await lotLevel(batchItem, 'B1')).toMatchObject({
      qty_on_hand: '10',
      value_minor: '1000',
    });
    expect(await itemLevel(batchItem)).toMatchObject({
      qty_on_hand: '15',
      value_minor: '2000',
    });
  });

  it('keeps a serial number to one unit that cannot be in stock twice', async () => {
    const receive = (qty: string, no = 'SN-1') =>
      post(
        '/documents/receipts',
        doc([
          line(serialItem, qty, { unitCostMinor: '50000', lot: { lotNo: no } }),
        ]),
      );
    await receive('2').expect(400);
    await receive('1').expect(201);
    await receive('1').expect(409);
    const sn = await lotId(serialItem, 'SN-1');
    await post(
      '/documents/issues',
      doc([line(serialItem, '1', { lotId: sn })]),
    ).expect(201);
    await post(
      '/documents/issues',
      doc([line(serialItem, '1', { lotId: sn })]),
    ).expect(409);
    // Once sold it may come back in, as a return would.
    await receive('1').expect(201);
    expect(await lotLevel(serialItem, 'SN-1')).toMatchObject({
      qty_on_hand: '1',
      value_minor: '50000',
    });
  });

  it('checks the digits of an IMEI', async () => {
    const receive = (no: string) =>
      post(
        '/documents/receipts',
        doc([
          line(imeiItem, '1', { unitCostMinor: '9000', lot: { lotNo: no } }),
        ]),
      );
    await receive('490154203237519').expect(400);
    await receive('12345').expect(400);
    await receive('490154203237518').expect(201);
    expect(await lotLevel(imeiItem, '490154203237518')).toMatchObject({
      qty_on_hand: '1',
    });
  });

  it('fixes tracking once an item has had stock', async () => {
    await patch(`/items/${batchItem}`, {
      tracking: 'none',
      hasExpiry: false,
    }).expect(409);
  });

  it('lists what can be picked, earliest expiry first, and reports stock about to expire', async () => {
    const day = (n: number) =>
      new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const item = (
      await makeItem('Yoghurt', {
        tracking: 'batch',
        hasExpiry: true,
        salePriceMinor: '70',
      }).expect(201)
    ).body.id;
    await post(
      '/documents/receipts',
      doc([
        line(item, '6', {
          unitCostMinor: '40',
          lot: { lotNo: 'Y-LATE', expiryDate: day(200) },
        }),
        line(item, '4', {
          unitCostMinor: '40',
          lot: { lotNo: 'Y-SOON', expiryDate: day(10), salePriceMinor: '55' },
        }),
        line(item, '2', {
          unitCostMinor: '40',
          lot: { lotNo: 'Y-GONE', expiryDate: day(-3) },
        }),
      ]),
    ).expect(201);

    const avail = (
      await get(
        `/inventory/lots/available?itemId=${item}&warehouseId=${main}`,
      ).expect(200)
    ).body;
    expect(avail.map((l: { lotNo: string }) => l.lotNo)).toEqual([
      'Y-GONE',
      'Y-SOON',
      'Y-LATE',
    ]);
    expect(avail[0]).toMatchObject({ expired: true, quantity: '2' });
    // A lot's own price wins; otherwise the item's.
    expect(avail[1]).toMatchObject({
      salePriceMinor: '55',
      expired: false,
      daysToExpiry: 10,
    });
    expect(avail[2]).toMatchObject({ salePriceMinor: '70' });

    // The default window (30 days) holds the expired and the soon lots, not the late one.
    const near = (await get('/inventory/reports/near-expiry').expect(200)).body;
    expect(near.days).toBe(30);
    const names = near.rows.map((r: { lotNo: string }) => r.lotNo);
    expect(names).toEqual(expect.arrayContaining(['Y-GONE', 'Y-SOON']));
    expect(names).not.toContain('Y-LATE');
    expect(
      near.rows.find((r: { lotNo: string }) => r.lotNo === 'Y-GONE'),
    ).toMatchObject({
      expired: true,
      valueMinor: '80',
    });
    // A wider window, set per tenant or asked for, brings the late lot in.
    expect(
      (
        await get('/inventory/reports/near-expiry?days=365').expect(200)
      ).body.rows.map((r: { lotNo: string }) => r.lotNo),
    ).toContain('Y-LATE');
    await auth(api().put('/api/v1/inventory/lots/settings'))
      .send({ nearExpiryDays: 5 })
      .expect(200);
    expect(
      (await get('/inventory/reports/near-expiry').expect(200)).body.rows.map(
        (r: { lotNo: string }) => r.lotNo,
      ),
    ).not.toContain('Y-SOON');

    const pdf = await get('/inventory/reports/near-expiry/pdf?days=365')
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('keeps tenant-defined lot fields and drops anything else', async () => {
    await auth(api().post('/api/v1/inventory/lots/fields'))
      .send({ code: 'warranty', label: 'Warranty (months)', kind: 'number' })
      .expect(201);
    await auth(api().post('/api/v1/inventory/lots/fields'))
      .send({ code: 'warranty', label: 'Again', kind: 'text' })
      .expect(409);
    const item = (await makeItem('Router', { tracking: 'serial' }).expect(201))
      .body.id;
    await post(
      '/documents/receipts',
      doc([
        line(item, '1', {
          unitCostMinor: '3000',
          lot: { lotNo: 'RT-1', attributes: { warranty: '24', evil: 'x' } },
        }),
      ]),
    ).expect(201);
    const lots = (await get(`/inventory/lots?itemId=${item}`).expect(200)).body;
    expect(lots.rows[0]).toMatchObject({
      lotNo: 'RT-1',
      attributes: { warranty: 24 },
      quantity: '1',
    });
    await auth(api().patch(`/api/v1/inventory/lots/${lots.rows[0].id}`))
      .send({ attributes: { warranty: 'abc' } })
      .expect(400);
    await auth(api().patch(`/api/v1/inventory/lots/${lots.rows[0].id}`))
      .send({ salePriceMinor: '4500' })
      .expect(200);
  });
  it('keeps one phone in one place, under either of its IMEI numbers', async () => {
    const [one, two, three] = [
      '861536030196001',
      '356938035643809',
      '490154203237518',
    ];
    const phone = (await makeItem('Dual SIM', { tracking: 'imei' }).expect(201))
      .body.id;
    const other = (
      await makeItem('Other phone', { tracking: 'imei' }).expect(201)
    ).body.id;
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const spare = (
      await post('/warehouses', {
        code: 'W2',
        name: 'Back room',
        branchId: branch.id,
      }).expect(201)
    ).body.id;
    const receive = (itemId: string, lot: object, warehouseId: string = main) =>
      post(
        '/documents/receipts',
        doc([
          {
            itemId,
            warehouseId,
            quantity: '1',
            unitCostMinor: '5000',
            lot,
          },
        ]),
      );
    await receive(phone, { lotNo: one, imei2: one }).expect(400);
    await receive(phone, { lotNo: one, imei2: '123' }).expect(400);
    await receive(phone, { lotNo: one, imei2: two }).expect(201);
    // In stock here, so it cannot come in anywhere else, by either number or as another item.
    await receive(phone, { lotNo: one }, spare).expect(409);
    await receive(phone, { lotNo: two }, spare).expect(409);
    await receive(other, { lotNo: two }).expect(409);
    await receive(other, { lotNo: three, imei2: one }).expect(409);

    const found = (await get(`/inventory/lots/lookup?code=${two}`).expect(200))
      .body;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      itemId: phone,
      lotNo: one,
      imei2: two,
      stock: [{ warehouseId: main, quantity: '1' }],
    });
    const scanned = (
      await get(`/inventory/items/by-code?code=${two}`).expect(200)
    ).body;
    expect(scanned).toMatchObject({
      item: { id: phone },
      lot: { lotNo: one },
    });

    await post(
      '/documents/issues',
      doc([line(phone, '1', { lotId: found[0].lotId })]),
    ).expect(201);
    await receive(phone, { lotNo: two }, spare).expect(201);
    const history = (
      await get(`/inventory/lots/${found[0].lotId}/history`).expect(200)
    ).body as Array<{ warehouse: string; quantity: string }>;
    expect(history.map((h) => [h.warehouse, h.quantity])).toEqual([
      ['Back room', '1'],
      ['Main store', '-1'],
      ['Main store', '1'],
    ]);
    expect(history[0]).not.toHaveProperty('valueDeltaMinor');
  });
  it('moves named phones between warehouses, one arriving and one short, at their own cost', async () => {
    const [kept, moved, lost] = [
      '356303071111114',
      '356303071111122',
      '356303071111130',
    ].map((no) => no);
    const phone = (
      await makeItem('Transfer phone', { tracking: 'imei' }).expect(201)
    ).body.id;
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const far = (
      await post('/warehouses', {
        code: 'W3',
        name: 'Far store',
        branchId: branch.id,
      }).expect(201)
    ).body.id;
    await post(
      '/documents/receipts',
      doc(
        [
          [kept, '100'],
          [moved, '200'],
          [lost, '301'],
        ].map(([lotNo, unitCostMinor]) =>
          line(phone, '1', { unitCostMinor, lot: { lotNo } }),
        ),
      ),
    ).expect(201);
    const [movedId, lostId] = [
      await lotId(phone, moved),
      await lotId(phone, lost),
    ];
    const send = (lines: object[]) =>
      post('/transfers', {
        fromWarehouseId: main,
        toWarehouseId: far,
        dispatchDate: '2026-12-02',
        idempotencyKey: randomUUID(),
        lines,
      });
    await send([{ itemId: phone, quantity: '2' }]).expect(400);
    await send([
      {
        itemId: phone,
        quantity: '2',
        lots: [{ lotId: movedId, quantity: '1' }],
      },
    ]).expect(400);
    const sent = (
      await send([
        {
          itemId: phone,
          quantity: '2',
          lots: [movedId, lostId].map((id) => ({ lotId: id, quantity: '1' })),
        },
      ]).expect(201)
    ).body;
    expect(sent.lines[0].lots).toHaveLength(2);
    // In transit is still somewhere: it cannot be received afresh or sent again.
    await post(
      '/documents/receipts',
      doc([line(phone, '1', { unitCostMinor: '1', lot: { lotNo: moved } })]),
    ).expect(409);
    await send([
      {
        itemId: phone,
        quantity: '1',
        lots: [{ lotId: movedId, quantity: '1' }],
      },
    ]).expect(409);

    const done = (
      await post(`/transfers/${sent.id}/receive`, {
        receiptDate: '2026-12-03',
        reason: 'one missing',
        idempotencyKey: randomUUID(),
        lines: [
          {
            itemId: phone,
            receivedQty: '1',
            shortQty: '1',
            lots: [
              { lotId: movedId, receivedQty: '1' },
              { lotId: lostId, receivedQty: '0', shortQty: '1' },
            ],
          },
        ],
      }).expect(200)
    ).body;
    expect(done.status).toBe('received');
    const at = await q(
      sql`SELECT w.name, t.lot_no, l.qty_on_hand, l.value_minor FROM iv_lot_levels l
          JOIN iv_lots t ON t.id = l.lot_id JOIN iv_warehouses w ON w.id = l.warehouse_id
          WHERE l.item_id = ${phone} AND l.qty_on_hand <> 0 ORDER BY t.lot_no`,
    );
    expect(at).toEqual([
      expect.objectContaining({
        name: 'Main store',
        lot_no: kept,
        value_minor: '100',
      }),
      expect.objectContaining({
        name: 'Far store',
        lot_no: moved,
        value_minor: '200',
      }),
    ]);
    const items = await q(
      sql`SELECT coalesce(sum(qty_on_hand), 0) AS qty, coalesce(sum(value_minor), 0) AS value
          FROM iv_stock_levels WHERE item_id = ${phone}`,
    );
    expect(items[0]).toMatchObject({ qty: '2', value: '300' });
  });
  it('counts phones unit by unit: a missing one is written off, an uncounted item is left alone', async () => {
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const shop = (
      await post('/warehouses', {
        code: 'W4',
        name: 'Shop floor',
        branchId: branch.id,
      }).expect(201)
    ).body.id;
    const made = async (name: string, numbers: string[]) => {
      const id = (await makeItem(name, { tracking: 'serial' }).expect(201)).body
        .id as string;
      await post(
        '/documents/receipts',
        doc(
          numbers.map((lotNo) => ({
            itemId: id,
            warehouseId: shop,
            quantity: '1',
            unitCostMinor: '500',
            lot: { lotNo },
          })),
        ),
      ).expect(201);
      return id;
    };
    const counted = await made('Counted tablet', ['T-1', 'T-2']);
    const skipped = await made('Skipped tablet', ['S-1']);
    const sheet = (
      await post('/counts', {
        warehouseId: shop,
        sheetDate: '2026-12-04',
      }).expect(201)
    ).body;
    const save = (lines: object[]) =>
      auth(api().put(`/api/v1/inventory/counts/${sheet.id}/lines`)).send({
        lines,
      });
    const present = await lotId(counted, 'T-1');
    await save([
      {
        itemId: counted,
        countedQty: '1',
        lots: [{ lotId: await lotId(skipped, 'S-1'), countedQty: '1' }],
      },
    ]).expect(409);
    await save([
      {
        itemId: counted,
        countedQty: '1',
        lots: [{ lotId: present, countedQty: '1' }],
      },
    ]).expect(200);
    await post(`/counts/${sheet.id}/post`).expect(200);
    expect(await lotLevel(counted, 'T-1')).toMatchObject({ qty_on_hand: '1' });
    expect(await lotLevel(counted, 'T-2')).toMatchObject({
      qty_on_hand: '0',
      value_minor: '0',
    });
    expect(await itemLevel(skipped)).toMatchObject({ qty_on_hand: '1' });
  });
  it('never writes units off by a bare total or a re-save, nor doubles one by a reversal', async () => {
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const [hall, attic] = await Promise.all(
      [
        ['W5', 'Hall'],
        ['W6', 'Attic'],
      ].map(
        async ([code, name]) =>
          (
            await post('/warehouses', {
              code,
              name,
              branchId: branch.id,
            }).expect(201)
          ).body.id as string,
      ),
    );
    const item = (await makeItem('Camera', { tracking: 'serial' }).expect(201))
      .body.id;
    const take = (lotNo: string, warehouseId: string) =>
      post(
        '/documents/receipts',
        doc([
          {
            itemId: item,
            warehouseId,
            quantity: '1',
            unitCostMinor: '500',
            lot: { lotNo },
          },
        ]),
      );
    await take('C-1', hall).expect(201);
    await take('C-2', hall).expect(201);
    const ids = {
      c1: await lotId(item, 'C-1'),
      c2: await lotId(item, 'C-2'),
    };
    const sheet = (
      await post('/counts', {
        warehouseId: hall,
        sheetDate: '2026-12-05',
      }).expect(201)
    ).body;
    const save = (lots: string[], countedQty: string) =>
      auth(api().put(`/api/v1/inventory/counts/${sheet.id}/lines`)).send({
        lines: [
          {
            itemId: item,
            countedQty,
            lots: lots.map((id) => ({ lotId: id, countedQty: '1' })),
          },
        ],
      });
    await save([], '2').expect(400);
    // One leaves and another arrives, so the item total is unchanged; saving must not hide that.
    const sold = (
      await post(
        '/documents/issues',
        doc([
          { itemId: item, warehouseId: hall, quantity: '1', lotId: ids.c2 },
        ]),
      ).expect(201)
    ).body as { id: string };
    await take('C-3', hall).expect(201);
    await save([ids.c1], '1').expect(200);
    await post(`/counts/${sheet.id}/post`).expect(409);
    expect(await lotLevel(item, 'C-1')).toMatchObject({ qty_on_hand: '1' });
    // The sold unit came back elsewhere: undoing the sale would make two of it.
    await take('C-2', attic).expect(201);
    await post(`/documents/${sold.id}/reverse`, {
      documentDate: '2026-12-05',
      idempotencyKey: randomUUID(),
    }).expect(409);
  });

  it('receives part of a batch transfer and leaves the rest on the way', async () => {
    const branch = (await get('/org/branches').expect(200)).body.rows[0];
    const to = (
      await post('/warehouses', {
        code: 'W7',
        name: 'Annex',
        branchId: branch.id,
      }).expect(201)
    ).body.id;
    const item = (await makeItem('Syrup', { tracking: 'batch' }).expect(201))
      .body.id;
    await post(
      '/documents/receipts',
      doc([line(item, '10', { unitCostMinor: '30', lot: { lotNo: 'S-9' } })]),
    ).expect(201);
    const lots = [{ lotId: await lotId(item, 'S-9'), quantity: '6' }];
    const sent = (
      await post('/transfers', {
        fromWarehouseId: main,
        toWarehouseId: to,
        dispatchDate: '2026-12-05',
        idempotencyKey: randomUUID(),
        lines: [{ itemId: item, quantity: '6', lots }],
      }).expect(201)
    ).body;
    const done = (
      await post(`/transfers/${sent.id}/receive`, {
        receiptDate: '2026-12-06',
        idempotencyKey: randomUUID(),
        lines: [
          {
            itemId: item,
            receivedQty: '2',
            lots: [{ lotId: lots[0].lotId, receivedQty: '2' }],
          },
        ],
      }).expect(200)
    ).body;
    expect(done.status).toBe('partially_received');
    expect(done.lines[0].lots[0]).toMatchObject({ inTransitQty: '4' });
    expect(await itemLevel(item)).toBeDefined();
  });

  it('shows another tenant nothing of a number', async () => {
    const other = await provisionTestTenant({ features: ['inventory'] });
    try {
      const theirs = (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', other.slug)
          .send({ email: other.ownerEmail, password: other.ownerPassword })
          .expect(201)
      ).body.accessToken;
      const ask = (url: string) =>
        api()
          .get(`/api/v1/inventory${url}`)
          .set('Authorization', `Bearer ${theirs}`)
          .expect(200);
      const mine = await lotId(imeiItem, '490154203237518');
      expect((await ask('/lots/lookup?code=490154203237518')).body).toEqual([]);
      expect((await ask('/items/by-code?code=490154203237518')).body).toEqual({
        item: null,
      });
      expect((await ask(`/lots/${mine}/history`)).body).toEqual([]);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
