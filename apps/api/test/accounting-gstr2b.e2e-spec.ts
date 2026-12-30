import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { gstinCheckDigit } from '../src/core/common/gstin';
import { Gstr2bService } from '../src/modules/accounting/gstr2b.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const gstin = (first14: string) => first14 + gstinCheckDigit(first14);
const OURS = gstin('29ABCDE1234F1Z');
const THEIRS = gstin('29PQRSX5678K1Z');

describe('GSTR-2B import and matching (e2e)', () => {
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

  /** Voucher number of each supplier bill. */
  const voucherOf: Record<string, string> = {};
  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/accounting/tax/presets/install').expect(201);
    await put('/org/company', {
      gstRegistered: true,
      gstNumber: OURS,
      gstRegistrationDate: '2021-07-01',
      gstStateCode: '29',
    }).expect(200);
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    const vendor = (
      await post('/accounting/parties', {
        code: 'V1',
        name: 'Supplier',
        kind: 'vendor',
        taxId: THEIRS,
      }).expect(201)
    ).body.id;
    await put(`/accounting/parties/${vendor}/tax-profile`, {
      jurisdictionCode: 'ST-A',
    }).expect(200);
    const group = (
      await get('/accounting/groups?search=Operating%20Expenses').expect(200)
    ).body.rows[0].id;
    const expense = (
      await post('/accounting/ledgers', {
        name: 'Rent',
        code: 'RENT-2B',
        nature: 'expense',
        groupId: group,
      }).expect(201)
    ).body.id;
    const taxCodeId = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body.rows.find((c: { code: string }) => c.code === 'TAX-18').id;
    for (const billNo of ['INV/001', 'INV/002'])
      voucherOf[billNo] = (
        await post('/accounting/invoices/purchase', {
          partyId: vendor,
          billNo,
          date: '2026-06-02',
          currency: 'INR',
          idempotencyKey: randomUUID(),
          items: [{ ledgerId: expense, amountMinor: '100000', taxCodeId }],
        }).expect(201)
      ).body.number;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const reconcile = async (more = '') =>
    (await get(`/accounting/gstr-2b?period=2026-06${more}`).expect(200)).body;

  it('matches the imported month and replaces it on a second import', async () => {
    const before = await reconcile();
    expect(before.counts.only_books).toBe(2);
    const { tax } = before.rows[0].books;
    const half = (Number(tax) / 2).toFixed(2);
    const csv = [
      'supplierGstin,documentType,documentNo,documentDate,taxable,igst,cgst,sgst,cess',
      `${THEIRS},invoice,inv-001,2026-06-02,"1,000.00",0,${half},${half},0`,
      `${THEIRS},invoice,OTHER-9,2026-06-03,500,0,45,45,0`,
    ].join('\n');
    const tenantContext = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString(),
      ).sub as string,
      allBranches: true,
    } as never;
    const service = app.get(Gstr2bService, { strict: false });
    for (let i = 0; i < 2; i += 1)
      await service.import(tenantContext, {
        period: '2026-06',
        gstin: OURS,
        csv,
      });
    const after = await reconcile();
    expect(after.imported).toBe(2);
    expect(after.counts).toEqual({
      matched: 1,
      mismatched: 0,
      only_books: 1,
      only_2b: 1,
    });
    expect((await reconcile('&status=only_2b')).rows[0].documentNo).toBe(
      'OTHER-9',
    );
  });

  it('reverses input credit and reclaims it, never past the line', async () => {
    const list = (await get('/accounting/itc').expect(200)).body;
    expect(list.total).toBe(4);
    const line = list.rows[0];
    const expense = (
      await get('/accounting/ledgers?search=RENT-2B').expect(200)
    ).body.rows[0].id;
    const half = String(Number(line.amountMinor) / 2);
    const body = (amountMinor: string) => ({
      amountMinor,
      date: '2026-06-30',
      reason: 'Not paid in time',
      idempotencyKey: randomUUID(),
    });
    const reverse = `/accounting/itc/${line.id}/reverse`;
    const reclaim = `/accounting/itc/${line.id}/reclaim`;
    await post(reclaim, body(half)).expect(409);
    const first = { ...body(half), expenseLedgerId: expense };
    await post(reverse, first).expect(201);
    expect((await post(reverse, first).expect(201)).body.replayed).toBe(true);
    await post(reverse, {
      ...body(line.amountMinor),
      expenseLedgerId: expense,
    }).expect(409);
    await post(reclaim, body(half)).expect(201);
    await post(reclaim, body('1')).expect(409);
    const after = (await get('/accounting/itc').expect(200)).body.rows.find(
      (r: { id: string }) => r.id === line.id,
    );
    expect(after).toMatchObject({
      reversedMinor: half,
      reclaimedMinor: half,
      reversibleMinor: line.amountMinor,
      reclaimableMinor: '0',
    });
    // The return shows what was given back and taken again, not only the set-off.
    const { rows } = (
      await get(
        '/accounting/tax/returns?report=gstr3b&from=2026-06-01&to=2026-06-30&limit=100',
      ).expect(200)
    ).body;
    const box = (name: string) =>
      rows.find((r: { box: string }) => r.box === name);
    const tax = (name: string) => Number(box(name).totalTax);
    expect(tax('4(B)(2)')).toBeGreaterThan(0);
    expect(tax('4(D)(1)')).toBe(tax('4(B)(2)'));

    // Reversing the June reclaim's journal in July leaves June as filed and takes it off in July.
    const reclaimed = (
      await get('/accounting/vouchers?limit=100').expect(200)
    ).body.rows.find((v: { narration?: string }) =>
      v.narration?.startsWith('ITC reclaim'),
    );
    await post(`/accounting/vouchers/${reclaimed.id}/reverse`, {
      idempotencyKey: randomUUID(),
      voucherDate: '2026-07-05',
    }).expect(201);
    const figures = async (from: string, to: string) =>
      (
        await get(
          `/accounting/tax/returns?report=gstr3b&from=${from}&to=${to}&limit=100`,
        ).expect(200)
      ).body.rows.find((r: { box: string }) => r.box === '4(D)(1)').totalTax;
    expect(Number(await figures('2026-06-01', '2026-06-30'))).toBe(
      tax('4(D)(1)'),
    );
    expect(Number(await figures('2026-07-01', '2026-07-31'))).toBe(
      -tax('4(D)(1)'),
    );
  });

  it('sets off a month once and records the filing', async () => {
    const overview = async (period = '2026-06') =>
      (await get(`/accounting/gst/overview?period=${period}`).expect(200)).body;
    const before = await overview();
    // Purchases only: everything is credit, nothing to pay.
    expect(Number(before.credit.cgst)).toBeGreaterThan(0);
    expect(before.cashTotalMinor).toBe('0');
    // INV/002 is in no statement, so its credit can be held back.
    expect(before.held.cgst).toBe('9000');
    const matched = await get(
      '/accounting/gst/overview?period=2026-06&matchedOnly=true',
    ).expect(200);
    expect(Number(matched.body.credit.cgst)).toBe(
      Number(before.credit.cgst) - 9000,
    );
    await get(
      '/accounting/gst/overview?period=2026-05&matchedOnly=true',
    ).expect(409);
    // Giving that credit back takes it out of the books, so it is no longer held as well.
    const itc = (await get('/accounting/itc').expect(200)).body.rows as Array<{
      id: string;
      number: string;
      component: string;
      amountMinor: string;
    }>;
    const unfiled = itc.find(
      (r) =>
        r.number === voucherOf['INV/002'] && /cgst|central/i.test(r.component),
    )!;
    const rent = (await get('/accounting/ledgers?search=RENT-2B').expect(200))
      .body.rows[0].id;
    await post(`/accounting/itc/${unfiled.id}/reverse`, {
      amountMinor: unfiled.amountMinor,
      date: '2026-06-30',
      reason: 'Supplier has not filed',
      idempotencyKey: randomUUID(),
      expenseLedgerId: rent,
    }).expect(201);
    const given = await get(
      '/accounting/gst/overview?period=2026-06&matchedOnly=true',
    ).expect(200);
    expect(given.body.held.cgst).toBe('0');
    expect(given.body.credit.cgst).toBe(matched.body.credit.cgst);

    const group = (
      await get('/accounting/groups?search=Sales').expect(200)
    ).body.rows.find((g: { nature: string }) => g.nature === 'income').id;
    const income = (
      await post('/accounting/ledgers', {
        name: 'Income',
        code: 'INC-2B',
        nature: 'income',
        groupId: group,
      }).expect(201)
    ).body.id;
    const customer = (
      await post('/accounting/parties', {
        code: 'C1',
        name: 'Buyer',
        kind: 'customer',
      }).expect(201)
    ).body.id;
    await put(`/accounting/parties/${customer}/tax-profile`, {
      jurisdictionCode: 'ST-A',
    }).expect(200);
    const taxCodeId = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body.rows.find((c: { code: string }) => c.code === 'TAX-18').id;
    await post('/accounting/invoices/sales', {
      partyId: customer,
      date: '2026-06-10',
      dueDate: '2026-12-31',
      currency: 'INR',
      idempotencyKey: randomUUID(),
      items: [{ ledgerId: income, amountMinor: '1000000', taxCodeId }],
    }).expect(201);
    const cash = (
      await get('/accounting/ledgers?limit=200').expect(200)
    ).body.rows.find((l: { nature: string }) => l.nature === 'asset').id;
    const due = await overview();
    expect(Number(due.cashTotalMinor)).toBeGreaterThan(0);
    const body = {
      period: '2026-06',
      date: '2026-07-15',
      paidFromLedgerId: cash,
    };
    await post('/accounting/gst/settlements', {
      ...body,
      date: '2026-06-30',
    }).expect(400);
    const done = (await post('/accounting/gst/settlements', body).expect(201))
      .body;
    expect(done).toMatchObject({
      posted: true,
      cashMinor: due.cashTotalMinor,
    });
    await post('/accounting/gst/settlements', body).expect(409);
    const after = await overview();
    expect(after.settled).toBe(true);
    expect(after.cashTotalMinor).toBe('0');
    await put('/accounting/gst/filings', {
      period: '2026-06',
      returnType: 'gstr3b',
      filedOn: '2026-07-20',
      reference: 'ARN-1',
    }).expect(200);
    expect((await overview()).filings).toHaveLength(1);
  });

  it('pays reverse-charge tax in cash and claims the same amount', async () => {
    const overview = async () =>
      (await get('/accounting/gst/overview?period=2026-08').expect(200)).body;
    const before = await overview();
    const vendor = (await get('/accounting/parties?search=V1').expect(200)).body
      .rows[0].id;
    const expense = (
      await get('/accounting/ledgers?search=RENT-2B').expect(200)
    ).body.rows[0].id;
    const taxCodeId = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body.rows.find((c: { code: string }) => c.code === 'TAX-18').id;
    await post('/accounting/invoices/purchase', {
      partyId: vendor,
      billNo: 'RCM/1',
      date: '2026-08-03',
      currency: 'INR',
      reverseCharge: true,
      idempotencyKey: randomUUID(),
      items: [{ ledgerId: expense, amountMinor: '100000', taxCodeId }],
    }).expect(201);
    const due = await overview();
    expect(due.reverseCharge).toMatchObject({ cgst: '9000', sgst: '9000' });
    expect(Number(due.cashTotalMinor) - Number(before.cashTotalMinor)).toBe(
      18000,
    );
    // Not the exact 9000: the reclaim reversed above left the credit overdrawn, and that is made good first.
    expect(Number(due.credit.cgst)).toBeGreaterThan(Number(before.credit.cgst));
    const cash = (
      await get('/accounting/ledgers?limit=200').expect(200)
    ).body.rows.find((l: { nature: string }) => l.nature === 'asset').id;
    await post('/accounting/gst/settlements', {
      period: '2026-08',
      date: '2026-09-15',
      paidFromLedgerId: cash,
    }).expect(201);
    const after = await overview();
    expect(after.reverseCharge).toMatchObject({ cgst: '0', sgst: '0' });
    expect(after.cashTotalMinor).toBe('0');
  });

  it('queues an import and refuses a request without one file', async () => {
    await post('/accounting/gstr-2b/import', { period: '2026-06' }).expect(400);
    await post('/accounting/gstr-2b/import', {
      period: '2026-13',
      csv: 'x',
    }).expect(400);
    await post('/accounting/gstr-2b/import', {
      period: '2026-05',
      csv: 'supplierGstin',
    }).expect(201);
  });
});
