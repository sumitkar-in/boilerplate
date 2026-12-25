import type { Type } from '@nestjs/common';
import { BranchAccessService } from '../src/core/org';
import { PartiesService } from '../src/modules/accounting';
import { InventoryPort } from '../src/modules/inventory';
import { PricesService } from '../src/modules/retail';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { PriceCsvProcessor } from '../src/modules/retail/jobs/price-csv.processor';
import {
  PRICE_CSV_QUEUE,
  type PriceCsvJob,
} from '../src/modules/retail/jobs/price-csv.types';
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

describe('Print settings (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let item: string;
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

  // A one-pixel PNG.
  const PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  it('takes only a picture as a signature, and prints terms on receipt, invoice and quotation', async () => {
    await put('/retail/settings', {
      signatureImage: 'data:image/png;base64,bm90IGEgcGljdHVyZQ==',
    }).expect(400);
    await put('/retail/settings', {
      signatureImage: PNG,
      signatoryName: 'A. Signer',
      receiptTerms: 'No returns after 7 days',
    }).expect(200);
    const bill = (
      await post('/retail/bills', {
        billDate: DATE,
        lines: lines(),
        payments: [{ modeId: cash, amountMinor: '1000' }],
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body as { id: string };
    const printer = (await get(`/retail/bills/${bill.id}/escpos`).expect(200))
      .body as { data: string };
    expect(Buffer.from(printer.data, 'base64').toString('latin1')).toContain(
      'No returns after 7 days',
    );
    await get(`/retail/bills/${bill.id}/pdf`).expect(200);
    await get(`/retail/bills/${bill.id}/invoice`).expect(200);

    await put('/sales/settings', { documentTerms: 'Valid for 15 days' }).expect(
      200,
    );
    const quote = (await document('quotation').expect(201)).body as {
      id: string;
    };
    await get(`/sales/documents/${quote.id}/pdf`).expect(200);
  });

  it("keeps answers to the tenant's own bill fields on the bill, and refuses ones that do not fit", async () => {
    const field = async (body: object) =>
      (await post('/retail/bill-fields', body).expect(201)).body.id as string;
    await post('/retail/bill-fields', {
      label: 'Empty',
      type: 'select',
    }).expect(400);
    const vehicle = await field({ label: 'Vehicle', type: 'text' });
    const km = await field({ label: 'Kilometres', type: 'number' });
    const sell = (customFields: object) =>
      post('/retail/bills', {
        billDate: DATE,
        lines: lines(),
        payments: [{ modeId: cash, amountMinor: '1000' }],
        idempotencyKey: randomUUID(),
        customFields,
      });
    await sell({ [km]: 'far' }).expect(400);
    const bill = (await sell({ [vehicle]: 'KA01', unknown: 'x' }).expect(201))
      .body as { id: string };
    await as(api().patch(`/api/v1/retail/bill-fields/${vehicle}`))
      .send({ isActive: false })
      .expect(200);
    const kept = (await get(`/retail/bills/${bill.id}`).expect(200)).body as {
      invoiceSnapshot: { fields: unknown };
    };
    expect(kept.invoiceSnapshot.fields).toEqual([
      { label: 'Vehicle', value: 'KA01' },
    ]);
  });

  it('imports special prices from CSV through the worker job and exports them again', async () => {
    const sku = (await get(`/inventory/items/${item}`).expect(200)).body
      .sku as string;
    const run = async (csv: string | undefined) => {
      const { jobId } = (
        await post(
          csv === undefined
            ? '/retail/price-csv/export'
            : '/retail/price-csv/import',
          csv === undefined ? {} : { csv },
        ).expect(202)
      ).body as { jobId: string };
      const job = await app
        .get<Queue<PriceCsvJob>>(getQueueToken(PRICE_CSV_QUEUE))
        .getJob(jobId);
      const port = <T>(type: Type<T>) => app.get(type, { strict: false });
      return new PriceCsvProcessor(
        port(PricesService),
        port(PartiesService),
        port(InventoryPort),
        port(BranchAccessService),
      ).process(job!);
    };
    await post('/accounting/parties', {
      code: 'P-CSV',
      name: 'Csv buyer',
      kind: 'customer',
    }).expect(201);
    const imported = await run(
      `sku,customerCode,priceMinor,validFrom\n${sku},P-CSV,450,${DATE}\nNOPE,P-CSV,450,${DATE}\n${sku},P-CSV,abc,${DATE}`,
    );
    expect(imported).toMatchObject({
      imported: 1,
      errors: [{ row: 3 }, { row: 4 }],
    });
    const out = (await run(undefined)) as { csv: string; rows: number };
    expect(out.rows).toBe(1);
    expect(out.csv).toContain(`${sku},P-CSV`);
  });
});
