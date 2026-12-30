import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CHART_PRESET } from '../src/modules/accounting/rules/presets/chart-default';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { LedgerVerifyService } from '../src/modules/accounting/ledger-verify.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { AiService } from '../src/core/ai/ai.service';
import { InsightsService } from '../src/modules/retail/insights.service';

const DATE = new Date().toISOString().slice(0, 10);
import {
  PAYMENT_GATEWAYS,
  type PaymentGateways,
} from '../src/core/adapters/payment/payment.port';
import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import type { fakeGateway } from '../src/core/adapters/payment/drivers/fake.driver';
import { PaymentLinksService } from '../src/modules/retail/payment-links.service';
import { CustomerMessagesService } from '../src/modules/retail/customer-messages.service';
import { FeatureFlagsService } from '../src/core/feature-flags/feature-flags.service';
import { ReportSchedulesService } from '../src/modules/retail/report-schedules.service';
import { SupplierRemindersService } from '../src/modules/retail/supplier-reminders.service';
import { LowStockService } from '../src/modules/inventory/low-stock.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';

describe('Retail: no tax, free lines, branch access, variance (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let member: string;
  let item: string;
  let sample: string;
  let warehouse: string;
  let vendor: string;
  let cash: string;
  let code: string;
  let a: string;
  let b: string;
  let variance: string;
  const api = () => request(app.getHttpServer());
  const as = (r: request.Test, t = token) =>
    r.set('x-tenant-id', tenant.slug).set('Authorization', `Bearer ${t}`);
  const get = (url: string, t?: string) => as(api().get(`/api/v1${url}`), t);
  const post = (url: string, body: object = {}, t?: string) =>
    as(api().post(`/api/v1${url}`), t).send(body);
  const patch = (url: string, body: object) =>
    as(api().patch(`/api/v1${url}`), undefined).send(body);
  const del = (url: string) => as(api().delete(`/api/v1${url}`));
  const put = (url: string, body: object) =>
    as(api().put(`/api/v1${url}`)).send(body);

  const ledger = async (ledgerCode: string, nature: string, group: string) => {
    const groups = (
      await get(
        `/accounting/groups?search=${encodeURIComponent(group)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return (
      await post('/accounting/ledgers', {
        name: ledgerCode,
        code: ledgerCode,
        nature,
        groupId: groups.find((g) => g.name === group)!.id,
      }).expect(201)
    ).body.id as string;
  };
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;

  const bill = (lines: object[], more: object = {}, t?: string) => {
    const body = {
      billDate: DATE,
      idempotencyKey: randomUUID(),
      lines,
      ...more,
    };
    return post('/retail/bills/preview', { billDate: DATE, lines }).then(
      (preview) =>
        post(
          '/retail/bills',
          {
            ...body,
            payments: [
              { modeId: cash, amountMinor: preview.body.totalMinor as string },
            ],
          },
          t,
        ),
    );
  };
  const line = (itemId: string, price: string, more: object = {}) => ({
    itemId,
    quantity: '1',
    unitPriceMinor: price,
    ...more,
  });
  const purchase = (lines: object[], more: object = {}) =>
    post('/retail/purchases', {
      partyId: vendor,
      supplierBillNo: `S-${randomUUID().slice(0, 8)}`,
      purchaseDate: DATE,
      idempotencyKey: randomUUID(),
      lines,
      ...more,
    });
  const receive = async (purchaseId: string) => {
    const lines = (await get(`/retail/purchases/${purchaseId}`).expect(200))
      .body.lines as Array<{ id: string; quantity: string }>;
    return post(`/retail/purchases/${purchaseId}/receive`, {
      warehouseId: warehouse,
      receiptDate: DATE,
      idempotencyKey: randomUUID(),
      lines: lines.map((l) => ({
        purchaseLineId: l.id,
        quantity: l.quantity,
      })),
    }).expect(201);
  };
  const returning = (lineNo: number, quantity = '1') => ({
    returnDate: DATE,
    reason: 'sent back',
    idempotencyKey: randomUUID(),
    lines: [{ lineNo, quantity }],
  });
  const balanceOf = async (ledgerId: string) => {
    const rows = (await get('/accounting/reports/trial-balance').expect(200))
      .body.rows as Array<{
      ledgerId: string;
      debitMinor: string;
      creditMinor: string;
    }>;
    const row = rows.find((r) => r.ledgerId === ledgerId);
    return row ? BigInt(row.debitMinor) - BigInt(row.creditMinor) : 0n;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['accounting', 'inventory', 'retail'],
    });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/accounting/tax/presets/install').expect(201);
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    code = (
      (await get('/accounting/tax-codes?limit=50').expect(200)).body
        .rows as Array<{ id: string; rateClass: string }>
    ).find((c) => c.rateClass === 'standard')!.id;
    const uom = (
      await post('/inventory/uoms', {
        code: 'EA',
        name: 'Each',
        qtyScale: 0,
      }).expect(201)
    ).body;
    const makeItem = async (name: string, more: object = {}) =>
      (
        await post('/inventory/items', {
          name,
          kind: 'goods',
          isStocked: true,
          baseUomId: uom.id,
          ...more,
        }).expect(201)
      ).body.id as string;
    item = await makeItem('Taxed', { taxCodeId: code });
    sample = await makeItem('Sample');
    a = (await post('/org/branches', { code: 'A', name: 'Alpha' }).expect(201))
      .body.id;
    b = (await post('/org/branches', { code: 'B', name: 'Beta' }).expect(201))
      .body.id;
    warehouse = (
      await post('/inventory/warehouses', {
        code: 'W1',
        name: 'Shop floor',
        branchId: a,
        isDefault: true,
      }).expect(201)
    ).body.id;
    vendor = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Mill',
        kind: 'vendor',
      }).expect(201)
    ).body.id;
    await put(`/accounting/parties/${vendor}/tax-profile`, {
      jurisdictionCode: 'ST-A',
    }).expect(200);
    variance = await ledger('PVAR', 'expense', 'Operating Expenses');
    await put('/retail/settings', {
      salesLedgerId: await ledger('SALES', 'income', 'Sales'),
      defaultWarehouseId: warehouse,
      purchaseVarianceLedgerId: variance,
    }).expect(200);
    cash = (
      await post('/retail/payment-modes', {
        code: 'CASH',
        name: 'Cash',
        ledgerId: await ledger('CASH', 'asset', 'Cash'),
      }).expect(201)
    ).body.id;
    for (const itemId of [item, sample]) {
      const p = await purchase([
        { itemId, quantity: '20', unitCostMinor: '100', taxCodeId: null },
      ]).expect(201);
      await receive(p.body.id);
    }
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    member = await login(email, 'E2eMemberPassw0rd!');
    const memberId = JSON.parse(
      Buffer.from(member.split('.')[1], 'base64url').toString(),
    ).sub as string;
    await put(`/org/users/${memberId}/branches`, { branchIds: [a] }).expect(
      200,
    );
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

  it('reads null as "no tax" and a missing code as the item default', async () => {
    const none = await bill([line(item, '1000', { taxCodeId: null })]);
    expect(none.body).toMatchObject({ taxMinor: '0', totalMinor: '1000' });
    const preset = await bill([line(item, '1000')]);
    expect(BigInt(preset.body.taxMinor)).toBeGreaterThan(0n);
    const cost = { itemId: item, quantity: '1', unitCostMinor: '1000' };
    const free = await purchase([{ ...cost, taxCodeId: null }]).expect(201);
    expect(free.body).toMatchObject({ taxMinor: '0' });
    const taxed = await purchase([cost]).expect(201);
    expect(BigInt(taxed.body.taxMinor)).toBeGreaterThan(0n);
  });

  it('bills a free line, keeps tax on the right line and takes each back', async () => {
    const made = await bill([line(sample, '0'), line(item, '1000')]);
    expect(made.status).toBe(201);
    const url = `/retail/sales-returns/source/${made.body.id}`;
    const freeBack = await post(url, returning(1)).expect(201);
    expect(freeBack.body.totalMinor).toBe('0');
    const listed = async () =>
      (
        (await get('/retail/bills?limit=100').expect(200)).body.rows as Array<{
          id: string;
          fullyReturned: boolean;
        }>
      ).find((r) => r.id === made.body.id)!;
    expect((await listed()).fullyReturned).toBe(false);
    const taxedBack = await post(url, {
      ...returning(2),
      refunds: [{ modeId: cash, amountMinor: made.body.totalMinor }],
    }).expect(201);
    expect(taxedBack.body.taxMinor).toBe(made.body.taxMinor);
    expect((await listed()).fullyReturned).toBe(true);
    const row = (
      await get(`/retail/sales-returns/${taxedBack.body.id}`).expect(200)
    ).body;
    expect(row.taxLines.length).toBeGreaterThan(0);
    await get(`/retail/sales-returns/${taxedBack.body.id}/pdf`).expect(200);
  });

  it('refuses a document worth nothing', async () => {
    expect((await bill([line(sample, '0')])).status).toBe(400);
    await purchase([
      { itemId: sample, quantity: '1', unitCostMinor: '0' },
    ]).expect(400);
  });

  it('receives and returns a free purchase line', async () => {
    const p = await purchase([
      { itemId: sample, quantity: '2', unitCostMinor: '0' },
      { itemId: item, quantity: '2', unitCostMinor: '100', taxCodeId: null },
    ]).expect(201);
    await receive(p.body.id);
    const back = await post(`/retail/purchase-returns/source/${p.body.id}`, {
      ...returning(1),
      warehouseId: warehouse,
    }).expect(201);
    expect(back.body.totalMinor).toBe('0');
    await get(`/retail/purchase-returns/${back.body.id}/pdf`).expect(200);
  });

  const clearing = async () => {
    const name = CHART_PRESET.data.ledgers.find(
      (l) => l.role === 'stock_received_not_billed',
    )!.name;
    const rows = (
      await get(
        `/accounting/ledgers?search=${encodeURIComponent(name)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return balanceOf(rows.find((l) => l.name === name)!.id);
  };
  const useVariance = (id: string | null) =>
    put('/retail/settings', { purchaseVarianceLedgerId: id }).expect(200);
  const both = (purchaseId: string) =>
    post(`/retail/purchase-returns/source/${purchaseId}`, {
      ...returning(1),
      lines: [
        { lineNo: 1, quantity: '1' },
        { lineNo: 2, quantity: '1' },
      ],
      warehouseId: warehouse,
    }).expect(201);

  it('leaves nothing in the clearing ledger when a variance ledger is set', async () => {
    const before = await clearing();
    const gap = await balanceOf(variance);
    const p = await purchase([
      { itemId: sample, quantity: '10', unitCostMinor: '900', taxCodeId: null },
    ]).expect(201);
    await receive(p.body.id);
    await post(`/retail/purchase-returns/source/${p.body.id}`, {
      ...returning(1, '10'),
      warehouseId: warehouse,
    }).expect(201);
    expect(await clearing()).toBe(before);
    expect(await balanceOf(variance)).not.toBe(gap);
    // Free goods alone: their stock value still leaves the clearing ledger.
    const free = await purchase([
      { itemId: sample, quantity: '1', unitCostMinor: '0' },
      { itemId: item, quantity: '1', unitCostMinor: '100', taxCodeId: null },
    ]).expect(201);
    await receive(free.body.id);
    const held = await clearing();
    await post(`/retail/purchase-returns/source/${free.body.id}`, {
      ...returning(1),
      warehouseId: warehouse,
    }).expect(201);
    expect(await clearing()).toBe(held);
  });

  it('returns a free line and a paid line together, with and without a variance ledger', async () => {
    for (const ledgerId of [variance, null]) {
      await useVariance(ledgerId);
      const p = await purchase([
        { itemId: sample, quantity: '1', unitCostMinor: '0' },
        { itemId: item, quantity: '1', unitCostMinor: '100', taxCodeId: null },
      ]).expect(201);
      await receive(p.body.id);
      await both(p.body.id);
    }
    await useVariance(variance);
    const made = await bill([line(sample, '0'), line(item, '1000')]);
    expect(made.status).toBe(201);
    await post(`/retail/sales-returns/source/${made.body.id}`, {
      ...returning(1),
      lines: [
        { lineNo: 1, quantity: '1' },
        { lineNo: 2, quantity: '1' },
      ],
      refunds: [{ modeId: cash, amountMinor: made.body.totalMinor }],
    }).expect(201);
  });

  it('takes a 100% discounted line through purchase, receipt and return', async () => {
    const p = await purchase([
      {
        itemId: item,
        quantity: '2',
        unitCostMinor: '100',
        discountMinor: '200',
        taxCodeId: code,
      },
      { itemId: item, quantity: '2', unitCostMinor: '1000', taxCodeId: code },
    ]).expect(201);
    expect(BigInt(p.body.taxMinor)).toBeGreaterThan(0n);
    await receive(p.body.id);
    const back = await post(`/retail/purchase-returns/source/${p.body.id}`, {
      ...returning(2, '2'),
      warehouseId: warehouse,
    }).expect(201);
    expect(back.body.taxMinor).toBe(p.body.taxMinor);
    const made = await bill([
      line(item, '100', { discountMinor: '100', taxCodeId: code }),
      line(item, '1000', { taxCodeId: code }),
    ]);
    expect(made.status).toBe(201);
  });

  it("hides another branch's held bills and advances", async () => {
    const draft = (
      await post('/retail/drafts', {
        label: 'Beta held',
        bill: {
          billDate: new Date().toISOString().slice(0, 10),
          branchId: b,
          lines: [line(item, '500')],
        },
      }).expect(201)
    ).body;
    await get(`/retail/drafts/${draft.id}`, member).expect(404);
    const customer = (
      await post('/accounting/parties', {
        code: 'C-BETA',
        name: 'Beta buyer',
        kind: 'customer',
      }).expect(201)
    ).body.id;
    const advance = (
      await post('/retail/advances', {
        advanceDate: new Date().toISOString().slice(0, 10),
        partyId: customer,
        modeId: cash,
        amountMinor: '100',
        branchId: b,
        idempotencyKey: 'advance-beta',
      }).expect(201)
    ).body;
    const listed = (await get('/retail/advances', member).expect(200)).body;
    expect(listed.rows).toEqual([]);
    await get(`/retail/advances/${advance.id}/open-bills`, member).expect(404);
  });

  it('records what a return needs, and charges no tax to a SEZ under a LUT', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const buyer = (
      await post('/accounting/parties', {
        code: 'C-SEZ',
        name: 'Zone unit',
        kind: 'customer',
      }).expect(201)
    ).body.id;
    await put(`/accounting/parties/${buyer}/tax-profile`, {
      jurisdictionCode: 'ST-A',
      supplyType: 'sez',
    }).expect(200);
    const sell = () =>
      post('/retail/bills', {
        billDate: today,
        idempotencyKey: randomUUID(),
        partyId: buyer,
        lines: [line(item, '1000')],
      });
    // No LUT yet: tax is charged, as between states.
    const taxed = await sell();
    expect(BigInt(taxed.body.taxMinor)).toBeGreaterThan(0n);
    await put('/accounting/tax/settings', {
      lutNumber: 'AD290000000000X',
      lutValidFrom: today,
      lutValidTo: today,
    }).expect(200);
    const free = await sell();
    expect(free.body).toMatchObject({ taxMinor: '0' });
  });

  it('owes the supplier the value only when we pay the tax ourselves', async () => {
    const expense = await ledger('RCM-EXP', 'expense', 'Operating Expenses');
    const code = (await get('/accounting/tax-codes?limit=50').expect(200)).body
      .rows as Array<{ id: string; rateClass: string }>;
    const body = (reverseCharge: boolean) => ({
      date: new Date().toISOString().slice(0, 10),
      currency: 'INR',
      partyId: vendor,
      billNo: reverseCharge ? 'RC-1' : 'RC-0',
      reverseCharge,
      idempotencyKey: randomUUID(),
      items: [
        {
          ledgerId: expense,
          amountMinor: '1000',
          taxCodeId: code.find((c) => c.rateClass === 'standard')!.id,
        },
      ],
    });
    const charged = await post('/accounting/invoices/purchase', body(false));
    const reverse = await post('/accounting/invoices/purchase', body(true));
    expect(charged.body.totalMinor).not.toBeUndefined();
    expect(reverse.status).toBe(201);
    // Same debits either way; only who is owed the tax differs.
    expect(reverse.body.totalMinor).toBe(charged.body.totalMinor);
    const owed = (
      await get(`/accounting/vouchers/${reverse.body.id}`).expect(200)
    ).body.lines as Array<{ creditMinor: string }>;
    expect(owed.map((l) => l.creditMinor)).toContain('1000');
  });

  it('reports the period for GST from what was posted', async () => {
    const day = new Date().toISOString().slice(0, 10);
    const report = async (name: string) =>
      (
        await get(
          `/accounting/tax/returns?report=${name}&from=${day}&to=${day}&limit=500`,
        ).expect(200)
      ).body as {
        total: number;
        rows: Array<Record<string, string | null>>;
      };
    const boxes = await report('gstr3b');
    const reverse = boxes.rows.find((r) => r.box === '3.1(d)')!;
    expect(Number(reverse.taxable)).toBeGreaterThan(0);
    const sales = await report('sales-register');
    expect(sales.total).toBeGreaterThan(0);
    const listed = await report('gstr1');
    expect(listed.rows.some((r) => r.section?.startsWith('hsn_'))).toBe(true);
    await get('/accounting/tax/returns?report=nope&from=x&to=y').expect(400);
  });

  it('deducts TDS from what the vendor is owed once the limit is crossed', async () => {
    const expense = await ledger('TDS-EXP', 'expense', 'Operating Expenses');
    const payable = await ledger('TDS-PAY', 'liability', 'Current Liabilities');
    await post('/accounting/withholding/sections/install', {
      tdsLedgerId: payable,
      tcsLedgerId: payable,
    }).expect(201);
    const bill = async (billNo: string, amountMinor: string) =>
      (
        await post('/accounting/invoices/purchase', {
          date: new Date().toISOString().slice(0, 10),
          currency: 'INR',
          partyId: vendor,
          billNo,
          withholdingSection: 'PROFESSIONAL',
          idempotencyKey: randomUUID(),
          items: [{ ledgerId: expense, amountMinor }],
        }).expect(201)
      ).body as { id: string };
    await bill('TDS-1', '3000000');
    await bill('TDS-2', '3000000');
    // After the catch-up only the new amount is taxed, not the earlier ones again.
    await bill('TDS-3', '1000000');
    const entries = (await get('/accounting/withholding/entries').expect(200))
      .body.rows as Array<{ amountMinor: string; baseMinor: string }>;
    // Nothing on the first; then both, once the year passes 50,000. The vendor gave no PAN, so it is 20%.
    expect(entries.map((e) => e.amountMinor).sort()).toEqual([
      '0',
      '1200000',
      '200000',
    ]);
  });

  it('says why an e-invoice cannot be made yet, and keeps posting independent', async () => {
    const income = await ledger('EINV-INC', 'income', 'Sales');
    const buyer = (
      await post('/accounting/parties', {
        code: 'B2B-1',
        name: 'Registered Buyer',
        kind: 'customer',
        taxId: '29ABCDE1234F1ZW',
      }).expect(201)
    ).body as { id: string };
    await post('/accounting/invoices/sales', {
      date: new Date().toISOString().slice(0, 10),
      currency: 'INR',
      partyId: buyer.id,
      idempotencyKey: randomUUID(),
      items: [{ ledgerId: income, amountMinor: '1000' }],
    }).expect(201);
    const list = (await get('/accounting/einvoices').expect(200)).body as {
      providerEnabled: boolean;
      rows: Array<{ voucherId: string }>;
    };
    expect(list.providerEnabled).toBe(false);
    expect(list.rows.length).toBeGreaterThan(0);
    const id = list.rows[0].voucherId;
    const json = await get(`/accounting/einvoices/${id}/json`).expect(400);
    expect((json.body as { message: string }).message).toContain('missing');
    await post(`/accounting/einvoices/${id}/submit`, {
      type: 'einvoice',
    }).expect(409);
  });

  it('keeps a user limited to branch A away from branch B', async () => {
    const theirs = (await bill([line(item, '500')], { branchId: b })).body;
    const mine = (await bill([line(item, '500')], { branchId: a }, member))
      .body;
    expect(mine.id).toBeDefined();
    const seen = (await get('/retail/bills?limit=100', member).expect(200)).body
      .rows as Array<{ id: string }>;
    expect(seen.map((r) => r.id)).toEqual([mine.id]);
    await get(`/retail/bills/${theirs.id}`, member).expect(404);
    await get(`/retail/bills/${theirs.id}/pdf`, member).expect(404);
    await get(`/retail/sales-returns/source/${theirs.id}`, member).expect(404);
    expect(
      (await bill([line(item, '500')], { branchId: b }, member)).status,
    ).toBe(403);
    expect((await bill([line(item, '500')], {}, member)).status).toBe(403);
    const bought = await purchase(
      [{ itemId: item, quantity: '2', unitCostMinor: '100', taxCodeId: null }],
      { branchId: b },
    ).expect(201);
    const grn = await receive(bought.body.id);
    const sentBack = await post(
      `/retail/purchase-returns/source/${bought.body.id}`,
      { ...returning(1), warehouseId: warehouse },
    ).expect(201);
    const took = await post(`/retail/sales-returns/source/${theirs.id}`, {
      ...returning(1),
      refunds: [{ modeId: cash, amountMinor: theirs.totalMinor }],
    }).expect(201);
    for (const [url, hidden] of [
      ['/retail/purchases', bought.body.id],
      ['/retail/grns', grn.body.id],
      ['/retail/purchase-returns', sentBack.body.id],
      ['/retail/sales-returns', took.body.id],
    ] as const) {
      const rows = (await get(`${url}?limit=100`, member).expect(200)).body
        .rows as Array<{ id: string }>;
      expect(rows.map((r) => r.id)).not.toContain(hidden);
      await get(`${url}/${hidden}`, member).expect(404);
    }
    await post(
      `/retail/purchases/${bought.body.id}/receive`,
      {
        warehouseId: warehouse,
        receiptDate: DATE,
        idempotencyKey: randomUUID(),
        lines: [{ purchaseLineId: randomUUID(), quantity: '1' }],
      },
      member,
    ).expect(403);
    await post(
      `/retail/purchase-returns/source/${bought.body.id}`,
      { ...returning(1), warehouseId: warehouse },
      member,
    ).expect(403);
    await post(
      `/retail/sales-returns/source/${theirs.id}`,
      returning(1),
      member,
    ).expect(403);
    // A member may see demand but not who is flagged, and no figures of a branch that is not theirs.
    await get(`/retail/insights/demand?date=${DATE}`, member).expect(200);
    const theirsOnly = (
      await get(
        `/retail/insights/demand?date=${DATE}&limit=200&branchId=${b}`,
        member,
      ).expect(200)
    ).body as { rows: Array<{ perWeek: number; onHand: string }> };
    expect(
      theirsOnly.rows.filter((r) => r.perWeek > 0 || Number(r.onHand) > 0),
    ).toEqual([]);
    await get(
      `/retail/insights/unusual?from=${DATE}&to=${DATE}`,
      member,
    ).expect(403);
    const day = (
      await get(`/retail/reports/day?date=${DATE}`, member).expect(200)
    ).body;
    expect(day.bills).toBe(1);
  });

  const customer = async (partyCode: string, name: string) =>
    (
      await post('/accounting/parties', {
        code: partyCode,
        name,
        kind: 'customer',
      }).expect(201)
    ).body.id as string;

  it('spreads a bill discount before tax and returns it line by line to the last unit', async () => {
    const made = await bill(
      [
        line(item, '999', { taxCodeId: code }),
        line(sample, '501', { taxCodeId: null }),
        line(sample, '0'),
      ],
      { billDiscountMinor: '100' },
    ).then((r) => r);
    expect(made.status).toBe(400); // paid for the undiscounted amount
    const lines = [
      line(item, '999', { taxCodeId: code }),
      line(sample, '501', { taxCodeId: null }),
    ];
    const preview = await post('/retail/bills/preview', {
      billDate: DATE,
      billDiscountMinor: '100',
      lines,
    }).expect(200);
    const sold = (
      await post('/retail/bills', {
        billDate: DATE,
        billDiscountMinor: '100',
        idempotencyKey: randomUUID(),
        lines,
        payments: [{ modeId: cash, amountMinor: preview.body.totalMinor }],
      }).expect(201)
    ).body;
    expect(sold.subtotalMinor).toBe('1400');
    let back = 0n;
    for (const lineNo of [1, 2]) {
      const total = (
        await post(`/retail/sales-returns/source/${sold.id}/preview`, {
          lines: [{ lineNo, quantity: '1' }],
        }).expect(200)
      ).body.totalMinor as string;
      await post(`/retail/sales-returns/source/${sold.id}`, {
        ...returning(lineNo),
        refunds: [{ modeId: cash, amountMinor: total }],
      }).expect(201);
      back += BigInt(total);
    }
    expect(back).toBe(BigInt(sold.totalMinor));
  });

  const sell = (more: object, price = '1000') =>
    post('/retail/bills', {
      billDate: DATE,
      idempotencyKey: randomUUID(),
      lines: [line(sample, price, { taxCodeId: null })],
      ...more,
    });
  const paid = (amountMinor: string) => ({
    payments: [{ modeId: cash, amountMinor }],
  });

  it('gives the last use of a coupon to one bill only', async () => {
    await post('/retail/coupons', {
      code: 'ONCE',
      kind: 'percent',
      valueBp: 1000,
      maxUses: 1,
    }).expect(201);
    const two = await Promise.all(
      [1, 2].map(() => sell({ couponCode: 'once', ...paid('900') })),
    );
    expect(two.map((r) => r.status).sort()).toEqual([201, 400]);
  });

  it('numbers from a chosen series and bills a held draft only once', async () => {
    const series = (
      await post('/retail/series', {
        code: 'WEB',
        name: 'Web',
        prefix: 'WEB-',
      }).expect(201)
    ).body;
    const draft = (
      await post('/retail/drafts', {
        label: 'Table 1',
        bill: {
          billDate: DATE,
          lines: [line(sample, '1000', { taxCodeId: null })],
        },
      }).expect(201)
    ).body;
    const made = await sell({
      seriesId: series.id,
      draftId: draft.id,
      ...paid('1000'),
    }).expect(201);
    expect(made.body.number).toMatch(/^WEB-/);
    await sell({ draftId: draft.id, ...paid('1000') }).expect(409);
  });

  it('replaces a bill, taking the old one back in the same step', async () => {
    const first = (await sell(paid('1000')).expect(201)).body;
    const second = (
      await sell({ replacesBillId: first.id, ...paid('800') }, '800').expect(
        201,
      )
    ).body;
    expect(second.replacesBillId).toBe(first.id);
    expect(
      (await get(`/retail/bills/${first.id}`).expect(200)).body.status,
    ).toBe('returned');
  });

  it('matches an advance to a credit bill and keeps the invoice as it was posted', async () => {
    const party = await customer('C100', 'Asha');
    const advance = (
      await post('/retail/advances', {
        advanceDate: DATE,
        partyId: party,
        modeId: cash,
        amountMinor: '600',
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    const made = (await sell({ partyId: party }).expect(201)).body;
    await post(`/retail/advances/${advance.id}/apply`, {
      billId: made.id,
      amountMinor: '700',
      idempotencyKey: randomUUID(),
    }).expect(409);
    await post(`/retail/advances/${advance.id}/apply`, {
      billId: made.id,
      amountMinor: '600',
      idempotencyKey: randomUUID(),
    }).expect(200);
    const rows = (await get('/retail/advances').expect(200)).body.rows;
    expect(rows[0].usedMinor).toBe('600');
    await as(api().patch(`/api/v1/accounting/parties/${party}`))
      .send({ name: 'Renamed' })
      .expect(200);
    const kept = (await get(`/retail/bills/${made.id}`).expect(200)).body;
    expect(kept.invoiceSnapshot.buyer.name).toBe('Asha');
    await get(`/retail/bills/${made.id}/invoice`).expect(200);
  });

  it('sells a service without stock, and does not buy it as goods', async () => {
    const uoms = (await get('/inventory/uoms?limit=1').expect(200)).body;
    const fitting = (
      await post('/inventory/items', {
        name: 'Fitting charge',
        kind: 'service',
        isStocked: false,
        baseUomId: uoms.rows[0].id,
      }).expect(201)
    ).body.id as string;
    const sold = await bill([line(fitting, '5000', { taxCodeId: null })]);
    expect(sold.status).toBe(201);
    // Buying a service is an expense, not a stock purchase.
    await purchase([
      {
        itemId: fitting,
        quantity: '1',
        unitCostMinor: '2000',
        taxCodeId: null,
      },
    ]).expect(400);
    const held = (
      await get(`/inventory/reports/stock-on-hand?itemId=${fitting}`).expect(
        200,
      )
    ).body;
    expect(held.total).toBe(0);
  });

  it('limits stock on hand to one branch', async () => {
    const count = async (query: string) =>
      (await get(`/inventory/reports/stock-on-hand?${query}`).expect(200)).body
        .total as number;
    expect(await count(`branchId=${a}`)).toBeGreaterThan(0);
    expect(await count(`branchId=${b}`)).toBe(0);
    // A member of branch A cannot look into B by asking for it.
    const other = await get(
      `/inventory/reports/stock-on-hand?branchId=${b}`,
      member,
    ).expect(200);
    expect(other.body.total).toBe(0);
  });

  it('mails low stock once, until it recovers', async () => {
    await put('/inventory/low-stock-alerts', {
      enabled: true,
      recipients: ['not-an-address'],
    }).expect(400);
    await put('/inventory/low-stock-alerts', {
      enabled: true,
      recipients: ['stores@e2e.test'],
    }).expect(200);
    const sent: string[] = [];
    const mail = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockImplementation((_t, to, _s, body) => {
        sent.push(`${to} ${body}`);
        return Promise.resolve() as never;
      });
    const alerts = app.get(LowStockService);
    const ctx = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
    } as TenantContext;
    await patch(`/inventory/items/${item}`, { reorderLevel: '1000' }).expect(
      200,
    );
    expect(await alerts.run(ctx)).toBeGreaterThan(0);
    expect(sent[0]).toContain('stores@e2e.test');
    expect(await alerts.run(ctx)).toBe(0);
    await patch(`/inventory/items/${item}`, { reorderLevel: '0' }).expect(200);
    await alerts.run(ctx);
    await patch(`/inventory/items/${item}`, { reorderLevel: '1000' }).expect(
      200,
    );
    expect(await alerts.run(ctx)).toBe(1);
    mail.mockRestore();
  });

  it('tells a person from a business', async () => {
    const made = async (code: string, more: object) =>
      (
        await post('/accounting/parties', {
          code,
          name: code,
          kind: 'customer',
          ...more,
        }).expect(201)
      ).body as { id: string; profileType: string | null };
    expect(
      (await made('TYPE-GST', { taxId: '29ABCDE1234F1ZW' })).profileType,
    ).toBe('business');
    const person = await made('TYPE-ONE', {});
    expect(person.profileType).toBeNull();
    await put(`/retail/customers/${person.id}/profile-type`, {
      profileType: 'individual',
    }).expect(200);
    await put(`/retail/customers/${person.id}/profile-type`, {
      profileType: 'robot',
    }).expect(400);
    const list = (await get('/retail/customers?search=TYPE-ONE').expect(200))
      .body.rows as Array<{ profileType: string }>;
    expect(list[0].profileType).toBe('individual');
  });

  it('refuses a new party with a wrong GSTIN check digit', async () => {
    await post('/accounting/parties', {
      code: 'BAD-GST',
      name: 'Typo',
      kind: 'customer',
      taxId: '29ABCDE1234F1Z0',
    }).expect(400);
  });

  it('warns or refuses a credit sale past the limit, and shows the customer', async () => {
    const buyer = (
      await post('/accounting/parties', {
        code: 'LIM-1',
        name: 'Limited',
        kind: 'customer',
      }).expect(201)
    ).body.id as string;
    await put(`/accounting/parties/${buyer}/credit`, {
      creditLimitMinor: '1500',
    }).expect(200);
    const sale = (key: string, amount: string) =>
      post('/retail/bills', {
        billDate: new Date().toISOString().slice(0, 10),
        partyId: buyer,
        branchId: a,
        lines: [line(item, amount, { taxCodeId: null })],
        idempotencyKey: key,
      });
    const first = await sale('limit-first-0001', '1000').expect(201);
    expect(first.body.warnings).toEqual([]);
    const over = await sale('limit-over-00001', '1000').expect(201);
    expect(over.body.warnings).toHaveLength(1);

    await put('/retail/settings', { creditLimitAction: 'block' }).expect(200);
    await sale('limit-blocked-001', '10').expect(409);
    // A repeat of a bill already made is answered, not judged again.
    await sale('limit-over-00001', '1000').expect(201);

    const standing = (
      await get(`/retail/customers/${buyer}/standing`).expect(200)
    ).body;
    expect(standing).toMatchObject({
      outstandingMinor: '2000',
      creditLimitMinor: '1500',
    });
    const bills = (await get(`/retail/customers/${buyer}/bills`).expect(200))
      .body;
    expect(bills.total).toBe(2);
    await get(`/retail/customers/${buyer}/receipts`).expect(200);
    // A bill of branch B is not in a branch A member's view of the customer.
    await post('/retail/bills', {
      billDate: new Date().toISOString().slice(0, 10),
      partyId: buyer,
      branchId: b,
      lines: [line(item, '10', { taxCodeId: null })],
      payments: [{ modeId: cash, amountMinor: '10' }],
      idempotencyKey: 'limit-branchb-01',
    }).expect(201);
    const seen = await get(`/retail/customers/${buyer}/bills`, member).expect(
      200,
    );
    expect(seen.body.total).toBe(2);
    const list = (await get('/retail/customers?search=Limited').expect(200))
      .body;
    expect(list.total).toBe(1);
    await put('/retail/settings', { creditLimitAction: 'warn' }).expect(200);
  });

  it('keeps addresses, groups and special prices for a customer', async () => {
    const party = async (code: string, name: string) =>
      (
        await post('/accounting/parties', {
          code,
          name,
          kind: 'customer',
        }).expect(201)
      ).body.id as string;
    const ann = await party('ADR-1', 'Ann');
    const bob = await party('ADR-2', 'Bob');
    const ship = (
      await post(`/retail/customers/${ann}/addresses`, {
        label: 'Godown',
        address: '4 Mill Road',
      }).expect(201)
    ).body.id as string;
    const sale = (key: string, partyId: string) =>
      post('/retail/bills', {
        billDate: new Date().toISOString().slice(0, 10),
        partyId,
        shipToId: ship,
        branchId: a,
        lines: [line(item, '100', { taxCodeId: null })],
        payments: [{ modeId: cash, amountMinor: '100' }],
        idempotencyKey: key,
      });
    const sent = await sale('ship-to-ann-001', ann).expect(201);
    expect(sent.body.invoiceSnapshot.buyer.shipTo).toContain('4 Mill Road');
    // Another customer's address is not accepted.
    await sale('ship-to-bob-001', bob).expect(400);

    const group = (
      await post('/retail/customers/groups', { name: 'Trade' }).expect(201)
    ).body.id as string;
    await put(`/retail/customers/${ann}/group`, { groupId: group }).expect(200);
    const price = (who: object, priceMinor: string) =>
      post('/retail/prices', {
        itemId: item,
        validFrom: '2026-01-01',
        priceMinor,
        ...who,
      });
    await price({ groupId: group }, '90').expect(201);
    await price({}, '1').expect(400);
    const mine = async () =>
      (
        await get(
          `/retail/customers/${ann}/prices?itemIds=${item},${sample}&date=2026-12-01`,
        ).expect(200)
      ).body.prices;
    expect(await mine()).toEqual({ [item]: '90' });
    await price({ partyId: ann }, '80').expect(201);
    expect(await mine()).toEqual({ [item]: '80' });
    await price({ partyId: ann }, '70').expect(409);
  });

  it('earns, redeems and takes back loyalty points', async () => {
    const who = (
      await post('/accounting/parties', {
        code: 'LOY-1',
        name: 'Loyal',
        kind: 'customer',
      }).expect(201)
    ).body.id as string;
    await put('/retail/settings', {
      loyaltyEnabled: true,
      loyaltyEarnPerMinor: '100',
      loyaltyPointValueMinor: '10',
    }).expect(200);
    const today = new Date().toISOString().slice(0, 10);
    const sale = (key: string, paid: string, more: object = {}) =>
      post('/retail/bills', {
        billDate: today,
        partyId: who,
        branchId: a,
        lines: [line(item, '500', { taxCodeId: null, quantity: '2' })],
        payments: [{ modeId: cash, amountMinor: paid }],
        idempotencyKey: key,
        ...more,
      });
    const points = async () =>
      (await get(`/retail/customers/${who}/standing`).expect(200)).body
        .points as number;

    const first = (await sale('loyal-first-001', '1000').expect(201)).body;
    expect(await points()).toBe(10);
    await sale('loyal-toomany-1', '890', { redeemPoints: 11 }).expect(400);
    // 10 points take 100 off, so 900 is paid and 9 points are earned.
    const spent = (
      await sale('loyal-second-01', '900', { redeemPoints: 10 }).expect(201)
    ).body;
    expect(spent).toMatchObject({ redeemedPoints: 10, redeemedMinor: '100' });
    // Reissued, the same points are given back and spent again: no free discount, nothing lost.
    const second = (
      await sale('loyal-again-001', '900', {
        redeemPoints: 10,
        replacesBillId: spent.id,
      }).expect(201)
    ).body;
    expect(second.totalMinor).toBe('900');
    expect(await points()).toBe(9);

    // Half of the second bill comes back: half of what it earned and spent.
    await post(`/retail/sales-returns/source/${second.id}`, {
      ...returning(1),
      refunds: [{ modeId: cash, amountMinor: '450' }],
    }).expect(201);
    expect(await points()).toBe(10);
    await post(`/retail/bills/${first.id}/return`, {
      returnDate: today,
      reason: 'all back',
      idempotencyKey: 'loyal-back-0001',
    }).expect(200);
    expect(await points()).toBe(0);
    await put('/retail/settings', { loyaltyEnabled: false }).expect(200);
  });

  it('shows what is owed to a supplier and reminds staff once', async () => {
    await post('/accounting/parties', {
      code: 'SUP-BAD',
      name: 'Typo supplier',
      kind: 'vendor',
      taxId: '29ABCDE1234F1Z0',
    }).expect(400);
    const standing = (
      await get(`/retail/suppliers/${vendor}/standing`).expect(200)
    ).body;
    expect(BigInt(standing.outstandingMinor)).toBeGreaterThan(0n);
    const bills = (await get(`/retail/suppliers/${vendor}/bills`).expect(200))
      .body;
    expect(bills.total).toBeGreaterThan(0);
    await get(`/retail/suppliers/${vendor}/payments`).expect(200);
    await get('/retail/suppliers/dues').expect(200);
    const listed = (await get('/retail/suppliers?search=Mill').expect(200))
      .body;
    expect(listed.total).toBe(1);

    await put('/retail/suppliers/reminders', {
      enabled: true,
      recipients: ['accounts@e2e.test'],
      daysBefore: 90,
    }).expect(200);
    const sent: string[] = [];
    const mail = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockImplementation((_t, to, _s, body) => {
        sent.push(`${to} ${body}`);
        return Promise.resolve() as never;
      });
    const reminders = app.get(SupplierRemindersService);
    const ctx = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
    } as TenantContext;
    // Far enough ahead that every dated bill is due.
    expect(await reminders.run(ctx, '2030-01-01')).toBeGreaterThan(0);
    expect(sent[0]).toContain('Mill');
    expect(await reminders.run(ctx, '2030-01-01')).toBe(0);
    mail.mockRestore();
  });

  it('emails customers about dues and receipts, once each and only when turned on', async () => {
    const party = await customer('C900', 'Bela');
    await patch(`/accounting/parties/${party}`, {
      email: 'bela@e2e.test',
    }).expect(200);
    await sell({ partyId: party }).expect(201);
    const [open] = (
      await get(`/accounting/bills?partyId=${party}&status=open`).expect(200)
    ).body.rows as Array<{ billNo: string; dueDate: string }>;
    const sent: string[] = [];
    const mail = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockImplementation((_t, to, subject, body) => {
        sent.push(`${to} | ${subject} | ${body}`);
        return Promise.resolve() as never;
      });
    const messages = app.get(CustomerMessagesService);
    const ctx = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
    } as TenantContext;
    const mine = () => sent.filter((m) => m.startsWith('bela@'));

    // Everything is off until it is turned on.
    expect(await messages.run(ctx, open.dueDate)).toBe(0);
    await put('/retail/customers/messaging', {
      dueAlertDays: 3,
      overdueEveryDays: 7,
      receipts: true,
    }).expect(200);

    await messages.run(ctx, open.dueDate);
    await messages.run(ctx, open.dueDate);
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toContain(open.billNo);

    // Overdue: once, not again the next day, again after the set gap.
    sent.length = 0;
    await messages.run(ctx, '2030-01-01');
    await messages.run(ctx, '2030-01-02');
    expect(mine()).toHaveLength(1);
    expect(mine()[0]).toContain('Overdue bills');
    await messages.run(ctx, '2030-01-09');
    expect(mine()).toHaveLength(2);

    sent.length = 0;
    await post('/retail/advances', {
      advanceDate: DATE,
      partyId: party,
      modeId: cash,
      amountMinor: '250',
      idempotencyKey: randomUUID(),
    }).expect(201);
    await messages.run(ctx, DATE);
    await messages.run(ctx, DATE);
    expect(mine().filter((m) => m.includes('| Receipt '))).toHaveLength(1);
    mail.mockRestore();
  });

  it('mails a saved report once per period, only to its subscriber', async () => {
    const saved = (
      await post('/retail/reports/saved', {
        name: `Sales ${randomUUID()}`,
        definition: { kind: 'sales', groupBy: 'day' },
      }).expect(201)
    ).body as { id: string };
    const flags = app.get(FeatureFlagsService);
    const schedule = { frequency: 'daily', format: 'csv' };
    await post('/retail/reports/schedules', {
      ...schedule,
      reportId: saved.id,
    }).expect(409);
    await flags.setEnabled(tenant.tenantId, 'notifications', true);
    await post('/retail/reports/schedules', {
      reportId: randomUUID(),
      frequency: 'daily',
      format: 'csv',
    }).expect(404);
    await post('/retail/reports/schedules', {
      reportId: saved.id,
      frequency: 'daily',
      format: 'csv',
    }).expect(201);
    expect((await get('/retail/reports/schedules').expect(200)).body).toEqual([
      expect.objectContaining({ reportId: saved.id, frequency: 'daily' }),
    ]);

    const sent: Array<{ to: string; files: string[] }> = [];
    const mail = jest
      .spyOn(app.get(NotificationsService), 'sendEmail')
      .mockImplementation((_t, to, _s, _b, files = []) => {
        sent.push({ to, files: files.map((f) => f.filename) });
        return Promise.resolve('') as never;
      });
    const schedules = app.get(ReportSchedulesService);
    const ctx = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
    };
    expect(await schedules.run(ctx, '2030-01-02')).toBe(1);
    expect(await schedules.run(ctx, '2030-01-02')).toBe(0);
    expect(await schedules.run(ctx, '2030-01-03')).toBe(1);
    expect(sent).toHaveLength(2);
    expect(sent[0].files).toEqual(['sales-by-day.csv']);
    // Another company's run sees none of these schedules.
    const other = await provisionTestTenant({
      features: ['accounting', 'inventory', 'retail'],
    });
    try {
      expect(
        await schedules.run(
          {
            tenantId: other.tenantId,
            tenantSlug: other.slug,
            schemaName: other.schemaName,
          },
          '2030-02-01',
        ),
      ).toBe(0);
      expect(sent).toHaveLength(2);
    } finally {
      await teardownTestTenant(other);
    }
    mail.mockRestore();

    const [mine] = (await get('/retail/reports/schedules').expect(200))
      .body as Array<{ id: string; lastError: string | null }>;
    expect(mine.lastError).toBeNull();
    await del(`/retail/reports/schedules/${mine.id}`).expect(200);
    expect((await get('/retail/reports/schedules')).body).toEqual([]);
    await del(`/retail/reports/saved/${saved.id}`).expect(200);
    await flags.setEnabled(tenant.tenantId, 'notifications', false);
  });

  it('forecasts demand and lists unusual bills only to those who approve', async () => {
    const demand = (
      await get(`/retail/insights/demand?date=${DATE}&limit=200`).expect(200)
    ).body as { rows: Array<{ perWeek: number }>; total: number };
    expect(demand.total).toBeGreaterThan(0);
    expect(demand.rows.some((r) => r.perWeek > 0)).toBe(true);

    const unusual = (
      await get(`/retail/insights/unusual?from=${DATE}&to=${DATE}`).expect(200)
    ).body as { bills: unknown[]; cashiers: unknown[] };
    expect(Array.isArray(unusual.bills)).toBe(true);

    await get('/retail/insights/demand?date=nonsense').expect(400);
    await get(`/retail/insights/unusual?from=${DATE}&to=2000-01-01`).expect(
      400,
    );
    await get(`/retail/insights/unusual?from=2000-01-01&to=${DATE}`).expect(
      400,
    );

    // Another company sees none of these sales or items.
    const other = await provisionTestTenant({
      features: ['accounting', 'inventory', 'retail'],
    });
    try {
      const theirs = await app.get(InsightsService, { strict: false }).demand(
        {
          tenantId: other.tenantId,
          tenantSlug: other.slug,
          schemaName: other.schemaName,
          permissions: new Set(['*']),
          userId: randomUUID(),
          allBranches: true,
        } as never,
        { date: DATE },
        DATE,
      );
      expect(theirs.total).toBe(0);
    } finally {
      await teardownTestTenant(other);
    }
  });

  it('makes a UPI QR for a UPI mode and keeps the payment reference', async () => {
    const modes = (await get('/retail/payment-modes').expect(200)).body;
    const card = modes[0];
    expect(card.kind).toBe('other');
    await patch(`/retail/payment-modes/${card.id}`, {
      upiVpa: 'shop@okbank',
      upiPayeeName: 'Shop',
    }).expect(400);
    await post('/retail/payment-modes', {
      code: 'UPI',
      name: 'UPI',
      kind: 'upi',
      ledgerId: card.ledgerId,
      upiVpa: 'not a vpa',
      upiPayeeName: 'Shop',
    }).expect(400);
    const upi = (
      await post('/retail/payment-modes', {
        code: 'UPI',
        name: 'UPI',
        kind: 'upi',
        ledgerId: card.ledgerId,
        upiVpa: 'shop@okbank',
        upiPayeeName: 'My Shop',
      }).expect(201)
    ).body;
    const intent = (
      await post('/retail/payments/upi-intent', {
        modeId: upi.id,
        amountMinor: '12345',
      }).expect(201)
    ).body;
    expect(intent.uri).toContain(
      'pa=shop@okbank&pn=My%20Shop&am=123.45&cu=INR',
    );
    expect(intent.qr).toMatch(/^data:image\/png;base64,/);
    await post('/retail/payments/upi-intent', {
      modeId: card.id,
      amountMinor: '100',
    }).expect(409);
  });

  it('collects a credit bill by payment link and books it once', async () => {
    const fake = app.get<PaymentGateways>(PAYMENT_GATEWAYS, { strict: false })
      .fake as ReturnType<typeof fakeGateway>;
    const modes = (await get('/retail/payment-modes').expect(200)).body;
    const saved = (
      await put('/retail/payments/gateway', {
        provider: 'fake',
        isLive: true,
        keyId: 'key-1',
        secret: 'very-secret',
        modeId: modes[0].id,
        isActive: true,
      }).expect(200)
    ).body;
    expect(JSON.stringify(saved)).not.toContain('very-secret');

    const bills = (await get('/retail/bills?limit=100').expect(200)).body.rows;
    let bill: { id: string } | undefined;
    let due = '0';
    for (const b of bills) {
      const s = (await get(`/retail/payments/bills/${b.id}`).expect(200)).body;
      if (s.dueMinor !== '0' && b.status === 'posted') {
        bill = b;
        due = s.dueMinor;
        break;
      }
    }
    expect(bill).toBeDefined();
    const link = (
      await post('/retail/payments/links', { billId: bill!.id }).expect(201)
    ).body;
    expect(link.status).toBe('pending');
    // A second request gets the same link, not a second way to pay.
    const again = await post('/retail/payments/links', { billId: bill!.id });
    expect(again.body.id).toBe(link.id);

    fake.set(link.providerId, {
      state: 'paid',
      paidMinor: BigInt(due),
      currency: 'INR',
      paymentId: 'pay_1',
    });
    const [one, two] = await Promise.all([
      post(`/retail/payments/links/${link.id}/check`),
      post(`/retail/payments/links/${link.id}/check`),
    ]);
    expect([one.status, two.status]).toEqual([201, 201]);
    await app.get(PaymentLinksService).checkAll({
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: '00000000-0000-0000-0000-000000000000',
      permissions: new Set([ORG_BRANCH_ACCESS_BYPASS]),
    } as unknown as TenantContext);
    const after = (await get(`/retail/payments/bills/${bill!.id}`).expect(200))
      .body;
    expect(after.dueMinor).toBe('0');
    expect(after.links[0].status).toBe('posted');
    const advances = (await get('/retail/advances?limit=100').expect(200)).body
      .rows as Array<{ reference: string }>;
    expect(advances.filter((a) => a.reference === 'pay_1')).toHaveLength(1);
  });

  it('counts a drawer against its own sales and books the difference', async () => {
    const cashLedger = await ledger('TILL-CASH', 'asset', 'Cash');
    const short = await ledger('TILL-SHORT', 'expense', 'Operating Expenses');
    const mode = (
      await post('/retail/payment-modes', {
        code: 'DRAWER',
        name: 'Drawer',
        kind: 'cash',
        ledgerId: cashLedger,
      }).expect(201)
    ).body;
    const session = (
      await post('/retail/register/sessions', {
        till: 'T1',
        modeId: mode.id,
        openingMinor: '1000',
      }).expect(201)
    ).body;
    await post('/retail/register/sessions', {
      till: 'T2',
      modeId: mode.id,
      openingMinor: '0',
    }).expect(409);
    const party = (await get('/retail/customers?limit=1').expect(200)).body
      .rows[0];
    await put('/retail/settings', { cashMovementLedgerId: short }).expect(200);
    await post('/retail/advances', {
      advanceDate: '2026-12-25',
      partyId: party.id,
      modeId: mode.id,
      amountMinor: '500',
      idempotencyKey: 'register-advance-1',
    }).expect(201);
    await post(`/retail/register/sessions/${session.id}/movements`, {
      direction: 'out',
      amountMinor: '200',
      reason: 'Tea',
      idempotencyKey: 'register-move-1',
    }).expect(201);
    const expected = async () =>
      BigInt(
        (await get('/retail/register/current').expect(200)).body.totals
          .expected as string,
      );
    expect(await expected()).toBe(1300n);

    // A cash sale, part of it refunded, then another sale taken back whole.
    const lines = [line(item, '1000', { taxCodeId: null })];
    const due = BigInt(
      (
        await post('/retail/bills/preview', { billDate: DATE, lines }).expect(
          200,
        )
      ).body.totalMinor as string,
    );
    const sale = () =>
      post('/retail/bills', {
        billDate: DATE,
        idempotencyKey: randomUUID(),
        lines,
        payments: [{ modeId: mode.id, amountMinor: due.toString() }],
      });
    const first = (await sale().expect(201)).body;
    expect(await expected()).toBe(1300n + due);
    const second = (await sale().expect(201)).body;
    await post(`/retail/bills/${second.id}/return`, {
      returnDate: DATE,
      reason: 'Wrong item',
      idempotencyKey: randomUUID(),
    }).expect(200);
    expect(await expected()).toBe(1300n + due);
    await post(`/retail/sales-returns/source/${first.id}`, {
      ...returning(1),
      refunds: [{ modeId: mode.id, amountMinor: due.toString() }],
    }).expect(201);
    expect(await expected()).toBe(1300n);
    // A corrected bill takes the old cash back and adds the new.
    const wrong = (await sale().expect(201)).body;
    await post('/retail/bills', {
      billDate: DATE,
      idempotencyKey: randomUUID(),
      replacesBillId: wrong.id,
      lines,
      payments: [{ modeId: mode.id, amountMinor: due.toString() }],
    }).expect(201);
    expect(await expected()).toBe(1300n + due);
    // A count that does not match needs somewhere to book the difference.
    await post(`/retail/register/sessions/${session.id}/close`, {
      countedMinor: '1250',
    }).expect(409);
    await put('/retail/settings', {
      cashDifferenceLedgerId: short,
      cashMovementLedgerId: short,
      requireRegister: true,
    }).expect(200);
    // A sale racing the close is either counted or refused, never taken and left out.
    const before = await expected();
    const [late, closing] = await Promise.all([
      sale(),
      post(`/retail/register/sessions/${session.id}/close`, {
        countedMinor: (before - 50n).toString(),
      }),
    ]);
    expect(closing.status).toBe(201);
    const counted = BigInt(closing.body.expectedMinor as string);
    if (late.status === 201) expect(counted).toBe(before + due);
    else {
      expect(late.status).toBe(409);
      expect(counted).toBe(before);
    }
    await post(`/retail/register/sessions/${session.id}/close`, {
      countedMinor: '1300',
    }).expect(409);
    // With the setting on, cash needs an open drawer.
    await post('/retail/advances', {
      advanceDate: '2026-12-25',
      partyId: party.id,
      modeId: mode.id,
      amountMinor: '100',
      idempotencyKey: 'register-advance-2',
    }).expect(409);
    await put('/retail/settings', { requireRegister: false }).expect(200);
  });

  it('books no wrong or test money, and keeps a late payment as an advance', async () => {
    const fake = app.get<PaymentGateways>(PAYMENT_GATEWAYS, { strict: false })
      .fake as ReturnType<typeof fakeGateway>;
    const party = (await get('/retail/customers?limit=1').expect(200)).body
      .rows[0];
    const lines = [line(item, '1000', { taxCodeId: null })];
    const credit = async () =>
      (
        await post('/retail/bills', {
          billDate: DATE,
          idempotencyKey: randomUUID(),
          partyId: party.id,
          lines,
          payments: [],
        }).expect(201)
      ).body;
    const linkFor = async (billId: string) =>
      (await post('/retail/payments/links', { billId }).expect(201)).body;
    const check = async (id: string) =>
      (await post(`/retail/payments/links/${id}/check`).expect(201)).body;
    const due = async (billId: string) =>
      (await get(`/retail/payments/bills/${billId}`).expect(200)).body
        .dueMinor as string;

    const one = await credit();
    const wrong = await linkFor(one.id);
    fake.set(wrong.providerId, {
      state: 'paid',
      paidMinor: 1n,
      currency: 'INR',
    });
    expect((await check(wrong.id)).status).toBe('mismatch');
    expect(await due(one.id)).not.toBe('0');

    // Paid by link after the bill was already settled by an advance.
    const link = await linkFor(one.id);
    const owed = await due(one.id);
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      kind: string;
    }>;
    const advance = (
      await post('/retail/advances', {
        advanceDate: DATE,
        partyId: party.id,
        modeId: modes.find((m) => m.kind !== 'cash')!.id,
        amountMinor: owed,
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    await post(`/retail/advances/${advance.id}/apply`, {
      billId: one.id,
      amountMinor: owed,
      idempotencyKey: randomUUID(),
    }).expect(200);
    fake.set(link.providerId, {
      state: 'paid',
      paidMinor: BigInt(link.amountMinor),
      currency: 'INR',
      paymentId: 'pay_late',
    });
    expect((await check(link.id)).status).toBe('posted');
    const advances = (await get('/retail/advances?limit=200').expect(200)).body
      .rows as Array<{ reference: string; usedMinor: string }>;
    expect(advances.find((a) => a.reference === 'pay_late')!.usedMinor).toBe(
      '0',
    );

    // A test account's payment is seen but never booked.
    await put('/retail/payments/gateway', {
      provider: 'fake',
      isLive: false,
      keyId: 'key-test',
      modeId: modes.find((m) => m.kind !== 'cash')!.id,
      isActive: true,
    }).expect(200);
    const two = await credit();
    const trial = await linkFor(two.id);
    fake.set(trial.providerId, {
      state: 'paid',
      paidMinor: BigInt(trial.amountMinor),
      currency: 'INR',
    });
    expect((await check(trial.id)).status).toBe('test');
    expect(await due(two.id)).toBe(trial.amountMinor);
  });

  it('finds an item by its exact code only, and keeps a held bill whole', async () => {
    const rows = (await get('/inventory/items?limit=1').expect(200)).body.rows;
    const sku = rows[0].sku as string;
    const hit = (
      await get(`/inventory/items/by-code?code=${sku.toLowerCase()}`).expect(
        200,
      )
    ).body.item;
    expect(hit.id).toBe(rows[0].id);
    const miss = (
      await get(`/inventory/items/by-code?code=${sku.slice(0, -1)}`).expect(200)
    ).body.item;
    expect(miss).toBeNull();
    const held = (
      await post('/retail/drafts', {
        label: 'Parked',
        bill: {
          billDate: DATE,
          seriesId: randomUUID(),
          lines: [line(item, '10', { taxCodeId: null })],
        },
      }).expect(201)
    ).body;
    expect(held.payload.seriesId).toBeDefined();
  });

  it('runs a shift on a terminal and reports it by cashier', async () => {
    const terminal = (
      await post('/retail/register/terminals', { name: 'Front' }).expect(201)
    ).body;
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      kind: string;
    }>;
    const drawer = modes.find((m) => m.kind === 'cash')!.id;
    await post('/retail/register/sessions', {
      till: 'x',
      modeId: drawer,
      openingMinor: '100',
    }).expect(400);
    const session = (
      await post('/retail/register/sessions', {
        till: 'x',
        terminalId: terminal.id,
        modeId: drawer,
        openingMinor: '100',
      }).expect(201)
    ).body;
    expect(session.till).toBe('Front');
    // A card sale belongs to the shift but puts nothing in the drawer.
    const card = modes.find((m) => m.kind !== 'cash')!.id;
    const lines = [line(item, '100', { taxCodeId: null })];
    const due = (
      await post('/retail/bills/preview', { billDate: DATE, lines }).expect(200)
    ).body.totalMinor as string;
    await post('/retail/bills', {
      billDate: DATE,
      idempotencyKey: randomUUID(),
      lines,
      payments: [{ modeId: card, amountMinor: due }],
    }).expect(201);
    const now = (await get('/retail/register/current').expect(200)).body;
    expect(now.totals.expected).toBe('100');
    const report = (
      await get(`/retail/reports/cashiers?from=${DATE}&to=${DATE}`).expect(200)
    ).body as Array<{ bills: number; returns: number; name: string }>;
    expect(report.reduce((n, r) => n + r.bills, 0)).toBeGreaterThan(0);
    expect(report.reduce((n, r) => n + r.returns, 0)).toBeGreaterThan(0);
    await post(`/retail/register/sessions/${session.id}/close`, {
      countedMinor: '100',
    }).expect(201);
    await patch(`/retail/register/terminals/${terminal.id}`, {
      isActive: false,
    }).expect(200);
  });

  it('exchanges goods in one step, netting the value and posting once', async () => {
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      kind: string;
    }>;
    const card = modes.find((m) => m.kind !== 'cash')!.id;
    const sell = async (price: string) => {
      const lines = [line(item, price, { taxCodeId: null })];
      const due = (
        await post('/retail/bills/preview', { billDate: DATE, lines }).expect(
          200,
        )
      ).body.totalMinor as string;
      const bill = await post('/retail/bills', {
        billDate: DATE,
        idempotencyKey: randomUUID(),
        lines,
        payments: [{ modeId: card, amountMinor: due }],
      }).expect(201);
      return { id: bill.body.id as string, due };
    };
    const count = async () =>
      (await get('/retail/bills?limit=1').expect(200)).body.total as number;

    const old = await sell('100');
    const before = await count();
    const body = {
      returnDate: DATE,
      reason: 'Wrong size',
      idempotencyKey: randomUUID(),
      lines: [{ lineNo: 1, quantity: '1' }],
      bill: { billDate: DATE, lines: [line(item, '300', { taxCodeId: null })] },
    };
    const url = `/retail/sales-returns/source/${old.id}/exchange`;
    // A walk-in who pays nothing extra leaves a balance: the whole exchange is refused.
    await post(url, body).expect(400);
    expect(await count()).toBe(before);
    const extra = (BigInt('300') - BigInt(old.due)).toString();
    const full = { ...body, payments: [{ modeId: card, amountMinor: extra }] };
    const first = (await post(url, full).expect(201)).body;
    expect(first.appliedMinor).toBe(old.due);
    const again = (await post(url, full).expect(201)).body;
    expect(again.billId).toBe(first.billId);
    expect(await count()).toBe(before + 1);

    // Cheaper goods: the difference goes back.
    const other = await sell('100');
    await post(`/retail/sales-returns/source/${other.id}/exchange`, {
      ...body,
      idempotencyKey: randomUUID(),
      bill: { billDate: DATE, lines: [line(item, '50', { taxCodeId: null })] },
      refunds: [{ modeId: card, amountMinor: '50' }],
    }).expect(201);
    const listed = (await get('/retail/payment-modes').expect(200))
      .body as Array<{ kind: string }>;
    expect(listed.some((m) => m.kind === 'exchange')).toBe(false);
  });

  it('stops a discount above the limit until a manager approves that bill, once', async () => {
    const put = (path: string, body: object) =>
      as(request(app.getHttpServer()).put(`/api/v1${path}`), token).send(body);
    await put('/retail/settings', { memberDiscountLimitBp: 1000 }).expect(200);
    const rows = (await get('/inventory/items?limit=100').expect(200)).body
      .rows as Array<{ id: string; salePriceMinor: string | null }>;
    const priced = rows.find((r) => r.id === item)!;
    await as(
      request(app.getHttpServer()).patch(`/api/v1/inventory/items/${item}`),
      token,
    )
      .send({ salePriceMinor: '1000' })
      .expect(200);
    const asMember = (path: string, body: object) =>
      as(request(app.getHttpServer()).post(`/api/v1${path}`), member).send(
        body,
      );
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      kind: string;
    }>;
    const card = modes.find((m) => m.kind !== 'cash')!.id;
    // The price was lowered by half on the line itself: that is a discount too.
    const lines = [line(item, '500', { taxCodeId: null })];
    const preview = (
      await asMember('/retail/bills/preview', {
        billDate: DATE,
        branchId: a,
        lines,
      }).expect(200)
    ).body;
    expect(preview.discount.over).toBe(true);
    const bill = () => ({
      billDate: DATE,
      branchId: a,
      idempotencyKey: randomUUID(),
      lines,
      payments: [{ modeId: card, amountMinor: preview.totalMinor }],
    });
    await asMember('/retail/bills', bill()).expect(409);
    const asked = (
      await asMember('/retail/discount-approvals', {
        billDate: DATE,
        branchId: a,
        lines,
      }).expect(200)
    ).body;
    await asMember(`/retail/discount-approvals/${asked.id}/approve`, {}).expect(
      403,
    );
    await post(`/retail/discount-approvals/${asked.id}/approve`, {}).expect(
      200,
    );
    await asMember('/retail/bills', bill()).expect(201);
    await asMember('/retail/bills', bill()).expect(409);
    await put('/retail/settings', { memberDiscountLimitBp: null }).expect(200);
    await as(
      request(app.getHttpServer()).patch(`/api/v1/inventory/items/${item}`),
      token,
    )
      .send({ salePriceMinor: priced?.salePriceMinor ?? '0' })
      .expect(200);
  });

  it('bills a sale sent again only once, and nothing when the money does not match', async () => {
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      kind: string;
    }>;
    const card = modes.find((m) => m.kind !== 'cash')!.id;
    const lines = [line(item, '100', { taxCodeId: null })];
    const sale = {
      billDate: DATE,
      idempotencyKey: randomUUID(),
      lines,
      payments: [{ modeId: card, amountMinor: '1' }],
    };
    await post('/retail/bills', sale).expect(400);
    const due = (
      await post('/retail/bills/preview', { billDate: DATE, lines }).expect(200)
    ).body.totalMinor as string;
    const paid = { ...sale, payments: [{ modeId: card, amountMinor: due }] };
    const first = (await post('/retail/bills', paid).expect(201)).body;
    const again = (await post('/retail/bills', paid).expect(201)).body;
    expect(again.id).toBe(first.id);
  });

  it('keeps an exchange in the branch of the sale and refuses to reverse it whole', async () => {
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      kind: string;
    }>;
    const card = modes.find((m) => m.kind !== 'cash')!.id;
    const lines = [line(item, '100', { taxCodeId: null })];
    const due = (
      await post('/retail/bills/preview', { billDate: DATE, lines }).expect(200)
    ).body.totalMinor as string;
    const old = (
      await post('/retail/bills', {
        billDate: DATE,
        branchId: a,
        idempotencyKey: randomUUID(),
        lines,
        payments: [{ modeId: card, amountMinor: due }],
      }).expect(201)
    ).body;
    const done = (
      await post(`/retail/sales-returns/source/${old.id}/exchange`, {
        returnDate: DATE,
        reason: 'Wrong size',
        idempotencyKey: randomUUID(),
        lines: [{ lineNo: 1, quantity: '1' }],
        bill: { billDate: DATE, lines },
      }).expect(201)
    ).body;
    const fresh = (await get(`/retail/bills/${done.billId}`).expect(200)).body;
    expect(fresh.branchId).toBe(a);
    await post(`/retail/bills/${done.billId}/return`, {
      returnDate: DATE,
      reason: 'Changed mind',
      idempotencyKey: randomUUID(),
    }).expect(409);
  });

  it('lists the ledgers of the cash book and reads one with its running balance', async () => {
    const cashBooks = (
      await get('/accounting/reports/books?kind=cash').expect(200)
    ).body.rows as Array<{ id: string }>;
    const bank = (await get('/accounting/reports/books?kind=bank').expect(200))
      .body.rows as Array<{ id: string }>;
    expect(cashBooks.length).toBeGreaterThan(0);
    expect(bank.some((b) => cashBooks.some((c) => c.id === b.id))).toBe(false);
    await get(`/accounting/reports/ledger?ledgerId=${cashBooks[0].id}`).expect(
      200,
    );
    await get('/accounting/reports/books?kind=other').expect(400);
  });

  it('reports figures that tie out with the bills and the day report', async () => {
    type Report = {
      columns: Array<{ key: string }>;
      rows: Array<Record<string, string>>;
      totals: Record<string, string>;
    };
    const url = (query: string) =>
      `/retail/reports/table?from=${DATE}&to=${DATE}&${query}`;
    const report = async (query: string, token?: string) =>
      (await get(url(query), token).expect(200)).body as Report;
    const day = (await get(`/retail/reports/day?date=${DATE}`).expect(200))
      .body as {
      returnedMinor: string;
    };
    const sales = await report('kind=sales');
    const returned = (await get(`/retail/bills?limit=500`).expect(200)).body
      .rows as Array<{ billDate: string; totalMinor: string }>;
    // Billed today, less everything taken back today.
    const billed = returned
      .filter((b) => b.billDate === DATE)
      .reduce((s, b) => s + BigInt(b.totalMinor), 0n);
    expect(sales.totals.total).toBe(String(billed - BigInt(day.returnedMinor)));
    for (const by of [
      'week',
      'month',
      'product',
      'category',
      'customer',
      'branch',
    ]) {
      const other = await report(`kind=sales&groupBy=${by}`);
      expect([by, other.totals.total]).toEqual([by, sales.totals.total]);
    }

    const custom = await report(
      'kind=sales&groupBy=month,product&measures=quantity,total',
    );
    expect(custom.columns.map((c) => c.key)).toEqual([
      'month',
      'product',
      'quantity',
      'total',
    ]);
    expect(Object.keys(custom.rows[0]).sort()).toEqual([
      'month',
      'product',
      'quantity',
      'total',
    ]);
    expect((await report('kind=sales&match=no-such-name')).rows).toEqual([]);

    const mine = await report('kind=sales', member);
    expect(mine.rows.length).toBeGreaterThan(0);
    for (const keys of [
      Object.keys(mine.rows[0]),
      mine.columns.map((c) => c.key),
    ]) {
      expect(keys).not.toContain('cost');
      expect(keys).not.toContain('margin');
    }
    await post('/retail/reports/saved', { name: 'No definition' }).expect(400);

    await report('kind=purchases&groupBy=supplier');
    expect((await report('kind=payments')).rows.length).toBeGreaterThan(0);
    // Tax collected follows the same returns and reversals as the sales behind it.
    const collected = (await report('kind=tax')).rows
      .filter((r) => r.direction === 'Collected on sales')
      .reduce((sum, r) => sum + BigInt(r.tax), 0n);
    expect(String(collected)).toBe(sales.totals.tax);
    await get(url('kind=payments&groupBy=day')).expect(400);
    await get(url('kind=sales&groupBy=day,week,month,product')).expect(400);
    await get(
      `/retail/reports/table?from=2024-01-01&to=${DATE}&kind=sales`,
    ).expect(400);

    const saved = await post('/retail/reports/saved', {
      name: 'Monthly products',
      definition: { kind: 'sales', groupBy: 'month,product' },
    }).expect(201);
    const list = (await get('/retail/reports/saved').expect(200)).body;
    expect(list).toHaveLength(1);
    await as(
      api().delete(`/api/v1/retail/reports/saved/${saved.body.id}`),
      member,
    ).expect(403);
    await as(
      api().delete(`/api/v1/retail/reports/saved/${saved.body.id}`),
      undefined,
    ).expect(200);

    // Payment modes agree with the day report, which counts the advances taken that day too.
    const modes = (await get(`/retail/reports/day?date=${DATE}`).expect(200))
      .body.byMode as Array<{ name: string; amountMinor: string }>;
    for (const row of (await report('kind=payments')).rows)
      expect([row.mode, row.net]).toEqual([
        row.mode,
        modes.find((m) => m.name === row.mode)?.amountMinor,
      ]);
    for (const format of ['csv', 'xlsx', 'pdf']) {
      const file = await get(
        `/retail/reports/table/export?from=${DATE}&to=${DATE}&kind=sales&groupBy=product&format=${format}`,
      ).expect(200);
      expect(file.headers['content-disposition']).toContain(`.${format}`);
    }
  });

  it('reports cost, margin, purchases and zero-rated sales through their returns', async () => {
    type Report = { rows: Array<Record<string, string>> };
    const rows = async (query: string) =>
      (
        (
          await get(
            `/retail/reports/table?from=${DATE}&to=${DATE}&${query}`,
          ).expect(200)
        ).body as Report
      ).rows;
    const uomId = (await get('/inventory/uoms?limit=1').expect(200)).body
      .rows[0].id as string;
    const fresh = (
      await post('/inventory/items', {
        name: 'Margin probe',
        kind: 'goods',
        isStocked: true,
        baseUomId: uomId,
      }).expect(201)
    ).body.id as string;
    const bought = await purchase([
      { itemId: fresh, quantity: '2', unitCostMinor: '700', taxCodeId: null },
    ]).expect(201);
    await receive(bought.body.id);
    const probe = async (kind: string) =>
      (await rows(`kind=${kind}&groupBy=product&match=margin probe`))[0];
    expect(await probe('purchases')).toMatchObject({
      net: '1400',
      total: '1400',
    });
    await post(`/retail/purchase-returns/source/${bought.body.id}`, {
      ...returning(1),
      warehouseId: warehouse,
    }).expect(201);
    expect(await probe('purchases')).toMatchObject({ total: '700' });

    const sold = await bill([line(fresh, '1000', { taxCodeId: null })]);
    expect(sold.status).toBe(201);
    expect(await probe('sales')).toMatchObject({
      net: '1000',
      cost: '700',
      margin: '300',
    });
    await post(`/retail/sales-returns/source/${sold.body.id}`, {
      ...returning(1),
      refunds: [{ modeId: cash, amountMinor: '1000' }],
    }).expect(201);
    expect(await probe('sales')).toMatchObject({
      net: '0',
      cost: '0',
      margin: '0',
    });

    const zero = (
      (await get('/accounting/tax-codes?limit=50').expect(200)).body
        .rows as Array<{ id: string; rateClass: string }>
    ).find((c) => c.rateClass === 'zero');
    if (!zero) throw new Error('the preset has no zero-rated code');
    const zeroBase = async () =>
      (await rows('kind=tax'))
        .filter(
          (r) =>
            r.rate === '0%' &&
            r.direction === 'Collected on sales' &&
            // Each component carries the whole taxable value, so one of them is enough.
            r.component === 'PART-A',
        )
        .reduce((sum, r) => sum + BigInt(r.net), 0n);
    const before = await zeroBase();
    const free = await bill([line(sample, '500', { taxCodeId: zero.id })]);
    expect(free.status).toBe(201);
    expect((await zeroBase()) - before).toBe(500n);
    await post(`/retail/sales-returns/source/${free.body.id}`, {
      ...returning(1),
      refunds: [{ modeId: cash, amountMinor: '500' }],
    }).expect(201);
    expect((await zeroBase()) - before).toBe(0n);
  });

  it('filters document lists by branch without widening what a user may see', async () => {
    const ids = async (url: string, t?: string) =>
      (
        (await get(url, t).expect(200)).body.rows as Array<{
          branchId: string | null;
        }>
      ).map((r) => r.branchId);
    for (const list of [
      'bills',
      'purchases',
      'grns',
      'advances',
      'sales-returns',
      'purchase-returns',
    ]) {
      const inA = await ids(`/retail/${list}?limit=100&branchId=${a}`);
      expect([list, inA.every((x) => x === a)]).toEqual([list, true]);
      // The member belongs to A only: asking for B yields nothing.
      expect([
        list,
        await ids(`/retail/${list}?branchId=${b}`, member),
      ]).toEqual([list, []]);
    }
    expect((await ids(`/retail/bills?branchId=${b}`)).length).toBeGreaterThan(
      0,
    );
    await get('/retail/bills?branchId=nonsense').expect(400);
    const mine = (await get('/retail/reports/branches', member).expect(200))
      .body as Array<{ id: string }>;
    expect(mine.map((x) => x.id)).toEqual([a]);
  });

  it('charges the branch price, and judges discounts against it', async () => {
    const on = `date=${DATE}&itemIds=${item}`;
    const price = (more: object, priceMinor: string) =>
      post('/retail/prices', {
        itemId: item,
        priceMinor,
        validFrom: DATE,
        ...more,
      });
    await price({ branchId: a }, '900').expect(201);
    await price({}, '900').expect(400);
    await price({ branchId: randomUUID() }, '900').expect(404);
    await price({ branchId: a }, '910').expect(409);
    const effective = async (query: string, t?: string) =>
      (await get(`/retail/prices/effective?${on}${query}`, t).expect(200)).body
        .prices as Record<string, string>;
    expect((await effective(`&branchId=${a}`))[item]).toBe('900');
    expect((await effective(`&branchId=${b}`))[item]).toBeUndefined();
    expect((await effective(''))[item]).toBeUndefined();
    await get(`/retail/prices/effective?${on}&branchId=${b}`, member).expect(
      404,
    );

    // At the branch price is no discount there; under it is.
    await put('/retail/settings', { memberDiscountLimitBp: 0 }).expect(200);
    const over = async (unitPrice: string) =>
      (
        await post(
          '/retail/bills/preview',
          {
            billDate: DATE,
            branchId: a,
            lines: [line(item, unitPrice, { taxCodeId: null })],
          },
          member,
        ).expect(200)
      ).body.discount.over as boolean;
    expect(await over('900')).toBe(false);
    expect(await over('899')).toBe(true);
    await put('/retail/settings', { memberDiscountLimitBp: null }).expect(200);
  });

  it('shows branches consolidated, on the home figures and by cashier', async () => {
    type Totals = { byBranch: Record<string, string>; totalMinor: string };
    const sheet = (
      await get(
        `/accounting/reports/by-branch/balance-sheet?to=${DATE}`,
      ).expect(200)
    ).body as { assetTotals: Totals; balanced: boolean };
    const whole = (
      await get(`/accounting/reports/balance-sheet?asOf=${DATE}`).expect(200)
    ).body as { assets: { totalMinor: string } };
    expect(sheet.balanced).toBe(true);
    expect(sheet.assetTotals.totalMinor).toBe(whole.assets.totalMinor);

    const month = `${DATE.slice(0, 7)}-01`;
    const overview = (
      await get(`/retail/reports/dashboard?date=${DATE}`).expect(200)
    ).body as { monthMinor: string };
    const byBranch = (
      await get(
        `/retail/reports/table?from=${month}&to=${DATE}&kind=sales&groupBy=branch`,
      ).expect(200)
    ).body as { totals: { total: string } };
    expect(overview.monthMinor).toBe(byBranch.totals.total);
    const theirs = (
      await get(`/retail/reports/dashboard?date=${DATE}`, member).expect(200)
    ).body as { branches: Array<{ id: string }> };
    expect(theirs.branches.map((x) => x.id)).toEqual([a]);

    const cashiers = (await get('/retail/bills/cashiers').expect(200))
      .body as Array<{ id: string; name: string }>;
    expect(cashiers.length).toBeGreaterThan(0);
    for (const c of cashiers) {
      const rows = (
        await get(`/retail/bills?limit=100&cashierId=${c.id}`).expect(200)
      ).body.rows as Array<{ createdBy: string; cashierName: string }>;
      expect(rows.length).toBeGreaterThan(0);
      expect(
        rows.every((r) => r.createdBy === c.id && r.cashierName === c.name),
      ).toBe(true);
    }
  });

  it('taxes a bill from the jurisdiction of the branch that makes it', async () => {
    const components = async (branchId: string) =>
      (
        await post('/retail/bills/preview', {
          billDate: DATE,
          branchId,
          partyId: vendorInState,
          lines: [line(item, '1000', { taxCodeId: code })],
        }).expect(200)
      ).body as { taxLines?: Array<{ component: string }>; taxMinor: string };
    const vendorInState = (
      await post('/accounting/parties', {
        code: 'C-STATE',
        name: 'Buyer in state A',
        kind: 'customer',
      }).expect(201)
    ).body.id as string;
    await put(`/accounting/parties/${vendorInState}/tax-profile`, {
      jurisdictionCode: 'ST-A',
    }).expect(200);
    await patch(`/org/branches/${b}`, { jurisdictionCode: 'ST-B' }).expect(200);
    const near = (await components(a)).taxLines!.map((l) => l.component);
    const far = (await components(b)).taxLines!.map((l) => l.component);
    expect(near).not.toEqual(far);
    expect(near.length).toBeGreaterThan(far.length);

    // Each branch files under its own registration.
    const [first, second] = ['29ABCDE1234F1ZW', '07ABCDE1234F1Z2'];
    await patch(`/org/branches/${a}`, { taxRegistrationRef: first }).expect(
      200,
    );
    await patch(`/org/branches/${b}`, { taxRegistrationRef: second }).expect(
      200,
    );
    for (const branchId of [a, b])
      expect(
        (
          await bill([line(item, '1000', { taxCodeId: code })], {
            branchId,
            partyId: vendorInState,
          })
        ).status,
      ).toBe(201);
    const filed = async (gstin: string) =>
      (
        await get(
          `/accounting/tax/returns?report=sales-register&from=${DATE}&to=${DATE}&gstin=${gstin}&limit=500`,
        ).expect(200)
      ).body as { gstins: string[]; total: number };
    const one = await filed(first);
    expect(one.gstins).toEqual(expect.arrayContaining([first, second]));
    expect((await filed(second)).total).toBe(1);
    expect(one.total).toBe(1);
  });

  it('keeps a second company apart in seller, stock, money and reports', async () => {
    const entity = (
      await post('/org/legal-entities', {
        code: 'SECOND',
        name: 'Second Traders',
        panNumber: 'PQRST5678K',
        address: '9 Dock Road',
      }).expect(201)
    ).body.id as string;
    // A GSTIN of another PAN is not this company's.
    await post('/org/legal-entities', {
      code: 'BAD',
      name: 'Bad',
      panNumber: 'PQRST5678K',
      gstin: '29ABCDE1234F1ZW',
    }).expect(400);
    const branch = (
      await post('/org/branches', {
        code: 'S1',
        name: 'Second shop',
        entityId: entity,
      }).expect(201)
    ).body.id as string;
    await patch(`/org/branches/${branch}`, {
      taxRegistrationRef: '29ABCDE1234F1ZW',
    }).expect(400);
    // Branch a has posted vouchers, so it stays where it is.
    const other = (
      await post('/org/legal-entities', {
        code: 'THIRD',
        name: 'Third',
      }).expect(201)
    ).body.id as string;
    await patch(`/org/branches/${a}`, { entityId: other }).expect(409);

    const own = (
      await post('/inventory/warehouses', {
        code: 'S1W',
        name: 'Second store',
        branchId: branch,
        isDefault: true,
      }).expect(201)
    ).body.id as string;
    // Neither company's documents move the other's goods.
    const crossed = await bill([line(item, '1000', { taxCodeId: null })], {
      branchId: branch,
      warehouseId: warehouse,
    });
    expect(crossed.status).toBe(409);
    await post('/inventory/transfers', {
      fromWarehouseId: warehouse,
      toWarehouseId: own,
      dispatchDate: DATE,
      idempotencyKey: randomUUID(),
      lines: [{ itemId: item, quantity: '1' }],
    }).expect(409);

    const p = await purchase(
      [{ itemId: item, quantity: '5', unitCostMinor: '100', taxCodeId: null }],
      { branchId: branch },
    ).expect(201);
    const lines = (await get(`/retail/purchases/${p.body.id}`).expect(200)).body
      .lines as Array<{ id: string; quantity: string }>;
    const grn = (warehouseId: string) =>
      post(`/retail/purchases/${p.body.id}/receive`, {
        warehouseId,
        receiptDate: DATE,
        idempotencyKey: randomUUID(),
        lines: lines.map((l) => ({
          purchaseLineId: l.id,
          quantity: l.quantity,
        })),
      });
    await grn(warehouse).expect(409);
    await grn(own).expect(201);

    const sold = await bill([line(item, '1000', { taxCodeId: null })], {
      branchId: branch,
      warehouseId: own,
    });
    expect(sold.status).toBe(201);
    const seller = async () =>
      (await get(`/retail/bills/${sold.body.id as string}`).expect(200)).body
        .invoiceSnapshot.seller as { name?: string; gstin: string | null };
    // With no GSTIN of its own it prints none, never the main company's.
    expect(await seller()).toMatchObject({
      name: 'Second Traders',
      gstin: null,
    });
    await patch(`/org/legal-entities/${entity}`, { name: 'Renamed' }).expect(
      200,
    );
    expect((await seller()).name).toBe('Second Traders');
    await get(`/retail/bills/${sold.body.id as string}/invoice`).expect(200);

    const report = (by: string, kind: string) =>
      get(
        `/accounting/reports/by-branch/${kind}?from=${DATE}&to=${DATE}&by=${by}`,
      ).expect(200);
    const byCompany = (await report('company', 'profit-loss')).body as {
      branches: Array<{ key: string }>;
      profit: { byBranch: Record<string, string>; totalMinor: string };
    };
    expect(byCompany.branches.map((c) => c.key)).toEqual([
      'main',
      entity,
      other,
    ]);
    expect(byCompany.profit.totalMinor).toBe(
      (await report('branch', 'profit-loss')).body.profit.totalMinor,
    );
    expect(
      Object.values(byCompany.profit.byBranch).reduce(
        (sum, v) => sum + BigInt(v),
        0n,
      ),
    ).toBe(BigInt(byCompany.profit.totalMinor));
    await report('company', 'balance-sheet');

    // The till receipt carries the second company's name, not the main registration.
    const slip = Buffer.from(
      (await get(`/retail/bills/${sold.body.id as string}/escpos`).expect(200))
        .body.data as string,
      'base64',
    ).toString('latin1');
    expect(slip).toContain('Second Traders');
    expect(slip).not.toContain('29ABCDE1234F1ZW');

    // Online money belongs to the main company only.
    const modes = (await get('/retail/payment-modes').expect(200))
      .body as Array<{
      id: string;
      upiVpa: string | null;
    }>;
    await post('/retail/payments/upi-intent', {
      modeId: modes.find((m) => m.upiVpa)!.id,
      amountMinor: '100',
      branchId: branch,
    }).expect(409);

    const buyer = (
      await post('/accounting/parties', {
        code: 'C-SECOND',
        name: 'Credit buyer',
        kind: 'customer',
      }).expect(201)
    ).body as { id: string; receivableLedgerId: string };
    const onCredit = await post('/retail/bills', {
      billDate: DATE,
      idempotencyKey: randomUUID(),
      partyId: buyer.id,
      branchId: branch,
      lines: [line(item, '1000', { taxCodeId: null })],
    }).expect(201);
    await post('/retail/payments/links', { billId: onCredit.body.id }).expect(
      409,
    );

    // A receipt settles the bill only when it is booked in the same company.
    const open = (
      await get(`/accounting/bills?partyId=${buyer.id}&limit=10`).expect(200)
    ).body.rows as Array<{ id: string }>;
    const types = (await get('/accounting/voucher-types').expect(200)).body;
    const journal = (
      (types.rows ?? types) as Array<{ id: string; kind: string }>
    ).find((v) => v.kind === 'journal')!.id;
    const cashLedger = await ledger('CASH2', 'asset', 'Cash');
    const receipt = async (branchId?: string) =>
      (
        await post('/accounting/vouchers', {
          voucherTypeId: journal,
          voucherDate: DATE,
          currency: 'INR',
          idempotencyKey: randomUUID(),
          branchId,
          lines: [
            { ledgerId: cashLedger, side: 'debit', minor: '1000' },
            {
              ledgerId: buyer.receivableLedgerId,
              side: 'credit',
              minor: '1000',
            },
          ],
        }).expect(201)
      ).body.id as string;
    const settle = async (voucherId: string) =>
      post(`/accounting/bills/${open[0].id}/allocate`, {
        settlementVoucherId: voucherId,
        settlementLineNo: 2,
        amountMinor: '1000',
        idempotencyKey: randomUUID(),
      });
    expect((await settle(await receipt(a))).status).toBe(409);
    expect((await settle(await receipt(branch))).status).toBe(201);
  });

  it('lets a cashier sell and nothing more', async () => {
    const email = `cashier-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eCashierPassw0rd!',
    }).expect(201);
    const first = await login(email, 'E2eCashierPassw0rd!');
    const id = JSON.parse(
      Buffer.from(first.split('.')[1], 'base64url').toString(),
    ).sub as string;
    await as(api().patch(`/api/v1/tenants/members/${id}/role`))
      .send({ roleKey: 'cashier' })
      .expect(200);
    const cashier = await login(email, 'E2eCashierPassw0rd!');
    for (const url of [
      '/org/branches',
      '/retail/settings',
      '/retail/payment-modes',
      '/inventory/items?limit=5',
      '/inventory/warehouses',
      '/accounting/parties?limit=5',
      '/accounting/tax-codes',
    ])
      await get(url, cashier).expect(200);
    const sold = await bill(
      [line(item, '100', { taxCodeId: null })],
      { branchId: a },
      cashier,
    );
    expect(sold.status).toBe(201);
    await post(
      `/retail/bills/${sold.body.id as string}/return`,
      {},
      cashier,
    ).expect(403);
    await get('/retail/purchases', cashier).expect(403);
    await get('/accounting/reports/trial-balance', cashier).expect(403);
    await post('/retail/payment-modes', {}, cashier).expect(403);
  });

  it('answers a question with an ordinary report, the model choosing only the query', async () => {
    const summary = (await get(`/retail/ai/summary?date=${DATE}`).expect(200))
      .body as { aiEnabled: boolean; current: { netMinor: string } };
    expect(summary.aiEnabled).toBe(false);
    expect(BigInt(summary.current.netMinor) > 0n).toBe(true);

    const asked = { question: 'Sales by month please', date: DATE };
    await post('/retail/ai/ask', asked).expect(503);

    const model = jest.spyOn(app.get(AiService, { strict: false }), 'complete');
    model.mockResolvedValueOnce(
      JSON.stringify({
        kind: 'sales',
        groupBy: ['month'],
        from: DATE,
        to: DATE,
      }),
    );
    const answer = (await post('/retail/ai/ask', asked).expect(200)).body as {
      table: { rows: unknown[] };
    };
    expect(answer.table.rows.length).toBe(1);

    // Rights are the reader's own, whatever the model picks: a member sees no cost or margin.
    model.mockResolvedValueOnce(
      JSON.stringify({
        kind: 'sales',
        groupBy: ['month'],
        from: DATE,
        to: DATE,
      }),
    );
    const theirs = (await post('/retail/ai/ask', asked, member).expect(200))
      .body as { table: { columns: Array<{ key: string }> } };
    expect(theirs.table.columns.map((c) => c.key)).not.toContain('cost');
    model.mockResolvedValueOnce('DROP TABLE retail_bills');
    await post('/retail/ai/ask', asked).expect(422);
    model.mockResolvedValueOnce('You sold 987654321 things.');
    const words = (
      await post('/retail/ai/summary/words', { date: DATE }).expect(200)
    ).body as { text: string | null };
    expect(words.text).toBeNull();
    model.mockRestore();
  });

  it('reads a photographed supplier bill into values, saving nothing', async () => {
    const ai = app.get(AiService, { strict: false });
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const send = (file: Buffer, token?: string) =>
      as(api().post('/api/v1/retail/ai/scan-bill'), token).attach(
        'file',
        file,
        'bill.png',
      );
    await send(Buffer.from('%PDF-1.7')).expect(400);
    await send(png).expect(503);

    const ocr = jest
      .spyOn(ai, 'readImage')
      .mockResolvedValue('ACME Traders\nBill AT/1\nPen 3 12.50');
    const model = jest.spyOn(ai, 'complete').mockResolvedValue(
      JSON.stringify({
        supplier: 'ACME Traders',
        billNo: 'AT/1',
        date: DATE,
        lines: [{ description: 'Pen', quantity: '3', unitPrice: '12.50' }],
      }),
    );
    const before = (await get('/retail/purchases?limit=1').expect(200)).body
      .total as number;
    const read = (await send(png).expect(200)).body as { lines: unknown[] };
    expect(read.lines).toEqual([
      { description: 'Pen', quantity: '3', unitCostMinor: '1250' },
    ]);
    await api()
      .post('/api/v1/retail/ai/scan-bill')
      .set('x-tenant-id', tenant.slug)
      .expect(401);
    expect(
      (await get('/retail/purchases?limit=1').expect(200)).body.total,
    ).toBe(before);
    ocr.mockRestore();
    model.mockRestore();
  });

  // Last: the extra bill and its return would shift the figures other tests compare.
  it('counts a whole return on the day it comes back', async () => {
    // A whole return counts on the day it comes back, even with no sale that day.
    const sold = await bill([line(item, '100')]);
    expect(sold.status).toBe(201);
    const next = new Date(Date.parse(DATE) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    await post(`/retail/bills/${sold.body.id as string}/return`, {
      returnDate: next,
      reason: 'sent back',
      idempotencyKey: randomUUID(),
    }).expect(200);
    const later = (
      await get(`/retail/insights/unusual?from=${next}&to=${next}`).expect(200)
    ).body as { cashiers: Array<{ soldMinor: string }> };
    expect(later.cashiers.map((c) => c.soldMinor)).toEqual(['0']);
  });
});
