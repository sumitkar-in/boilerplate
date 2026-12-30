import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { gstinCheckDigit } from '../src/core/common/gstin';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { LedgerVerifyService } from '../src/modules/accounting/ledger-verify.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const gstin = (first14: string) => first14 + gstinCheckDigit(first14);
const OURS = gstin('29ABCDE1234F1Z');

describe('GST on foreign-currency invoices (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let income: string;
  let expense: string;
  let abroad: string;
  let supplier: string;
  let taxCodeId: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);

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
    await put('/accounting/tax/settings', {
      jurisdictionCode: 'ST-A',
      lutNumber: 'AD290000000000X',
      lutValidFrom: '2026-04-01',
      lutValidTo: '2027-03-31',
    }).expect(200);
    const ledger = async (code: string, nature: string, group: string) =>
      (
        await post('/accounting/ledgers', {
          name: code,
          code,
          nature,
          groupId: (
            await get(
              `/accounting/groups?search=${encodeURIComponent(group)}`,
            ).expect(200)
          ).body.rows.find((g: { name: string }) => g.name === group).id,
        }).expect(201)
      ).body.id as string;
    income = await ledger('EXPORTS', 'income', 'Sales');
    expense = await ledger('CLOUD', 'expense', 'Operating Expenses');
    const overseas = async (code: string, kind: string) => {
      const { id } = (
        await post('/accounting/parties', { code, name: code, kind }).expect(
          201,
        )
      ).body as { id: string };
      await put(`/accounting/parties/${id}/tax-profile`, {
        supplyType: 'overseas',
      }).expect(200);
      return id;
    };
    abroad = await overseas('BUYER-US', 'customer');
    supplier = await overseas('CLOUD-US', 'vendor');
    taxCodeId = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body.rows.find((c: { code: string }) => c.code === 'TAX-18').id;
  });
  afterAll(async () => {
    // Whatever these tests posted, the nightly check must find nothing wrong.
    expect(
      await new LedgerVerifyService(
        app.get(TenantDbService, { strict: false }),
        app.get(AuditLogService, { strict: false }),
      ).verify(tenant),
    ).toEqual([]);
    await teardownTestTenant(tenant);
    await app.close();
  });

  const invoice = (over: object) =>
    post('/accounting/fx/invoices', {
      kind: 'sales',
      partyId: abroad,
      date: '2026-06-10',
      currency: 'USD',
      rate: '80',
      idempotencyKey: randomUUID(),
      items: [
        {
          ledgerId: income,
          foreignMinor: '10000',
          hsnCode: '998314',
          taxCodeId,
        },
      ],
      ...over,
    });
  const report = async (name: string) =>
    (
      await get(
        `/accounting/tax/returns?report=${name}&from=2026-06-01&to=2026-06-30`,
      ).expect(200)
    ).body.rows as Array<Record<string, string>>;

  it('files an export under a letter of undertaking, with no tax', async () => {
    await invoice({}).expect(201);
    const rows = await report('gstr1');
    expect(rows.find((r) => r.section === 'exp')).toMatchObject({
      category: 'export_without_tax',
      taxable: '8000.00',
      totalTax: '0.00',
    });
    expect(rows.find((r) => r.section === 'hsn_b2c')!.hsn).toBe('998314');
    expect(
      (await report('gstr3b')).find((r) => r.box === '3.1(b)')!.taxable,
    ).toBe('8000.00');
  });

  it('refuses an export that would charge tax in rupees', async () => {
    // Before the letter of undertaking began.
    await invoice({ date: '2026-03-10' }).expect(400);
  });

  it('pays the tax on an import itself and owes the supplier the price only', async () => {
    const body = {
      kind: 'purchase',
      partyId: supplier,
      billNo: 'CL-1',
      items: [{ ledgerId: expense, foreignMinor: '5000', taxCodeId }],
    };
    await invoice(body).expect(400);
    const { bills } = (
      await invoice({ ...body, reverseCharge: true }).expect(201)
    ).body as { bills: Array<{ amountMinor: string }> };
    expect(bills[0].amountMinor).toBe('400000');
    const owed = (await report('gstr3b')).find((r) => r.box === '3.1(d)')!;
    expect(owed).toMatchObject({ taxable: '4000.00', igst: '720.00' });
  });
});
