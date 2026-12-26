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

describe('Accounting receivables and payables (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let tenantDb: TenantDbService;
  let token: string;
  let income: string;
  let expense: string;
  let cash: string;
  let codeId: Record<string, string>;
  let customerIn: { id: string; receivableLedgerId: string };
  let vendor: { id: string; payableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const raw = async (q: ReturnType<typeof sql>) => {
    try {
      return await tenantDb.withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (db) => db.execute(q),
      );
    } catch (e) {
      const cause = (e as { cause?: Error }).cause;
      if (cause) throw cause;
      throw e;
    }
  };
  const login = async (email: string, password: string, of = tenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', of.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const group = async (name: string) =>
    (
      await get(`/accounting/groups?search=${encodeURIComponent(name)}`).expect(
        200,
      )
    ).body.rows.find((g: { name: string }) => g.name === name).id as string;
  const ledger = async (code: string, nature: string, groupName: string) =>
    (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: await group(groupName),
      }).expect(201)
    ).body.id as string;
  const sale = (over: Record<string, unknown> = {}) => ({
    partyId: customerIn.id,
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    dueDate: '2026-12-31',
    items: [
      { ledgerId: income, amountMinor: '100000', taxCodeId: codeId['TAX-18'] },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/accounting/tax/presets/install').expect(201);
    codeId = Object.fromEntries(
      (await get('/accounting/tax-codes?limit=50').expect(200)).body.rows.map(
        (c: { code: string; id: string }) => [c.code, c.id],
      ),
    );
    income = await ledger('INC-1', 'income', 'Sales');
    expense = await ledger('EXP-1', 'expense', 'Operating Expenses');
    cash = await ledger('CASH-1', 'asset', 'Cash');
    customerIn = (
      await post('/accounting/parties', {
        code: 'C-IN',
        name: 'Local',
        kind: 'customer',
      }).expect(201)
    ).body;
    vendor = (
      await post('/accounting/parties', {
        code: 'V1',
        name: 'Supplier',
        kind: 'vendor',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  type Party = Record<string, string> & { partyId: string };
  const balances = async (side: string, asOf: string) =>
    (await get(`/accounting/${side}?asOf=${asOf}&limit=100`).expect(200))
      .body as { rows: Party[]; totals: Record<string, string> };
  const control = async (partyId: string, asOf: string) =>
    (
      (
        await raw(sql`SELECT COALESCE(sum(l.debit_minor - l.credit_minor), 0)::text AS n
          FROM ac_voucher_lines l JOIN ac_vouchers v ON v.id = l.voucher_id
          JOIN ac_parties p ON p.receivable_ledger_id = l.ledger_id
          WHERE p.id = ${partyId}::uuid AND v.voucher_date <= ${asOf}::date`)
      ).rows[0] as { n: string }
    ).n;
  const ties = (r: Party) =>
    expect(BigInt(r.bills) - BigInt(r.unapplied) + BigInt(r.other)).toBe(
      BigInt(r.balance),
    );
  let receiptType: string;
  let journalType: string;

  const voucher = (
    voucherTypeId: string,
    voucherDate: string,
    dr: string,
    cr: string,
    minor: string,
  ) =>
    post('/accounting/vouchers', {
      voucherTypeId,
      voucherDate,
      currency: 'INR',
      idempotencyKey: key(),
      lines: [
        { ledgerId: dr, side: 'debit', minor },
        { ledgerId: cr, side: 'credit', minor },
      ],
    }).expect(201);

  beforeAll(async () => {
    const types = (await get('/accounting/voucher-types?limit=50')).body
      .rows as { id: string; code: string }[];
    receiptType = types.find((t) => t.code === 'RV')!.id;
    journalType = types.find((t) => t.code === 'JV')!.id;
  });

  it('adds open bills, unapplied receipts and other entries up to the control balance, on any date', async () => {
    const invoice = (date: string, dueDate: string) =>
      post(
        '/accounting/invoices/sales',
        sale({
          date,
          dueDate,
          items: [{ ledgerId: income, amountMinor: '1000' }],
        }),
      ).expect(201);
    const first = (await invoice('2026-04-01', '2026-04-15')).body;
    await invoice('2026-05-01', '2026-05-31');
    const gone = (await invoice('2026-05-02', '2026-06-30')).body;
    await post(`/accounting/vouchers/${gone.id}/reverse`, {
      voucherDate: '2026-06-05',
      idempotencyKey: key(),
    }).expect(201);
    const receipt = (
      await voucher(
        receiptType,
        '2026-05-10',
        cash,
        customerIn.receivableLedgerId,
        '700',
      )
    ).body;
    await post(`/accounting/bills/${first.bills[0].id}/allocate`, {
      settlementVoucherId: receipt.id,
      settlementLineNo: 2,
      amountMinor: '400',
      idempotencyKey: key(),
    }).expect(201);
    // An opening-style journal on the customer: neither a bill nor a receipt.
    await voucher(
      journalType,
      '2026-05-11',
      customerIn.receivableLedgerId,
      income,
      '55',
    );

    for (const asOf of ['2026-04-30', '2026-05-31', '2026-12-31']) {
      const r = await balances('receivables', asOf);
      const mine = r.rows.find((x) => x.partyId === customerIn.id)!;
      ties(mine);
      expect(mine.balance).toBe(await control(customerIn.id, asOf));
      const invoices = (
        await get(
          `/accounting/receivables/bills?asOf=${asOf}&partyId=${customerIn.id}`,
        ).expect(200)
      ).body;
      expect(invoices.totals.outstanding).toBe(mine.bills);
      const ageing = (
        await get(
          `/accounting/reports/ageing?asOf=${asOf}&partyId=${customerIn.id}`,
        ).expect(200)
      ).body;
      expect(ageing.totalMinor).toBe(invoices.totals.outstanding);
    }
    const may = (await balances('receivables', '2026-05-31')).rows[0];
    expect(may).toMatchObject({
      unapplied: '300',
      other: '55',
    });
    const compared = (
      await get(
        '/accounting/receivables/bills?asOf=2026-12-31&compareTo=2026-04-30',
      ).expect(200)
    ).body;
    expect(compared.totals.compared).toBe('1000');
    expect(compared.rows[0]).toMatchObject({ overdueDays: 260 });
  });

  it('takes a receipt from a bill, once, and never for more than is owed', async () => {
    const raise = async (amountMinor: string) =>
      (
        await post(
          '/accounting/invoices/sales',
          sale({ items: [{ ledgerId: income, amountMinor }] }),
        ).expect(201)
      ).body.bills[0].id as string;
    const bill = await raise('1000');
    const settle = (amountMinor: string, over: object = {}, id = bill) =>
      post(`/accounting/bills/${id}/settle`, {
        date: '2026-06-20',
        amountMinor,
        moneyLedgerId: cash,
        idempotencyKey: key(),
        ...over,
      });
    const sent = { idempotencyKey: key() };
    const made = (await settle('600', sent).expect(201)).body;
    expect((await settle('600', sent).expect(201)).body).toMatchObject({
      voucherId: made.voucherId,
      replayed: true,
    });
    await settle('500', sent).expect(409);
    await settle('401').expect(409);
    await settle('100', { moneyLedgerId: income }).expect(400);
    await settle('100', { date: '2026-01-01' }).expect(400);
    const both = await Promise.all([settle('400'), settle('400')]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      (await get(`/accounting/bills/${bill}`).expect(200)).body,
    ).toMatchObject({ outstandingMinor: '0' });
    const money = (
      await get('/accounting/settlements?advances=true&show=all').expect(200)
    ).body.rows as Array<{ voucherId: string; voucherKind: string }>;
    expect(money).toContainEqual(
      expect.objectContaining({
        voucherId: made.voucherId,
        voucherKind: 'receipt',
      }),
    );

    // An advance to the supplier, given back: it closes and does not stay open beside the refund.
    const types = (await get('/accounting/voucher-types?limit=50').expect(200))
      .body.rows as Array<{ id: string; kind: string }>;
    const advance = (
      await post('/accounting/vouchers', {
        voucherTypeId: types.find((t) => t.kind === 'payment')!.id,
        voucherDate: '2026-06-21',
        currency: 'INR',
        idempotencyKey: key(),
        lines: [
          { ledgerId: vendor.payableLedgerId, side: 'debit', minor: '250' },
          { ledgerId: cash, side: 'credit', minor: '250' },
        ],
      }).expect(201)
    ).body as { id: string };
    const open = async () =>
      (
        (
          await get(
            `/accounting/settlements?advances=true&partyId=${vendor.id}`,
          ).expect(200)
        ).body.rows as Array<{ voucherId: string; unappliedMinor: string }>
      ).find((r) => r.voucherId === advance.id)?.unappliedMinor;
    const refund = {
      voucherId: advance.id,
      lineNo: 1,
      date: '2026-06-22',
      amountMinor: '250',
      moneyLedgerId: cash,
      idempotencyKey: key(),
    };
    expect(await open()).toBe('250');
    await post('/accounting/advances/refund', refund).expect(201);
    expect(await open()).toBeUndefined();
    expect(
      (await post('/accounting/advances/refund', refund).expect(201)).body,
    ).toMatchObject({ replayed: true });
    await post('/accounting/advances/refund', {
      ...refund,
      idempotencyKey: key(),
    }).expect(409);

    await put('/accounting/settings/bank-matching', { days: 40 }).expect(400);
    await put('/accounting/settings/bank-matching', { days: 7 }).expect(200);

    // Approval of receipts closes this route too.
    await put('/accounting/settings/draft-approval', {
      kinds: ['receipt'],
    }).expect(200);
    await settle('50', {}, await raise('50')).expect(409);
  });

  it('keeps suppliers on their own side and refuses the anonymous', async () => {
    await post('/accounting/invoices/purchase', {
      partyId: vendor.id,
      billNo: 'S-1',
      date: '2026-05-01',
      currency: 'INR',
      idempotencyKey: key(),
      items: [{ ledgerId: expense, amountMinor: '900' }],
    }).expect(201);
    const r = await balances('payables', '2026-05-31');
    expect(r.rows.map((x) => x.partyId)).toEqual([vendor.id]);
    expect(r.rows[0]).toMatchObject({ bills: '900', balance: '900' });
    await get('/accounting/receivables?asOf=2026-05-31&search=zzz').expect(200);
    await api().get('/api/v1/accounting/receivables').expect(401);
  });
});
