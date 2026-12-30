import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { LedgerVerifyService } from '../src/modules/accounting/ledger-verify.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting credit and debit notes (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let tenantDb: TenantDbService;
  let token: string;
  let income: string;
  let expense: string;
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

  const balance = async (voucherId: string) => {
    const rows = (
      await raw(sql`SELECT COALESCE(sum(debit_minor), 0)::text AS dr, COALESCE(sum(credit_minor), 0)::text AS cr
        FROM ac_voucher_lines WHERE voucher_id = ${voucherId}::uuid`)
    ).rows[0] as { dr: string; cr: string };
    expect(rows.dr).toBe(rows.cr);
    return rows.dr;
  };
  const note = (
    originalVoucherId: string,
    amountMinor: string,
    over: Record<string, unknown> = {},
  ) =>
    post('/accounting/notes', {
      originalVoucherId,
      date: '2026-07-01',
      reason: 'return',
      idempotencyKey: key(),
      items: [{ itemNo: 1, amountMinor }],
      ...over,
    });
  const outstanding = async (voucherId: string) =>
    (
      await get('/accounting/registers/sales?limit=100').expect(200)
    ).body.rows.find((r: { id: string }) => r.id === voucherId).outstanding;
  const reverse = (id: string) =>
    post(`/accounting/vouchers/${id}/reverse`, {
      voucherDate: '2026-07-02',
      idempotencyKey: key(),
    });
  let invoice: string;

  beforeAll(async () => {
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    for (const p of [customerIn.id, vendor.id])
      await put(`/accounting/parties/${p}/tax-profile`, {
        jurisdictionCode: 'ST-A',
      }).expect(200);
    invoice = (
      await post(
        '/accounting/invoices/sales',
        sale({
          items: [
            {
              ledgerId: income,
              amountMinor: '1001',
              taxCodeId: codeId['TAX-18'],
            },
          ],
        }),
      ).expect(201)
    ).body.id;
  });

  it("takes back part of an invoice at its tax, settles its bill and adds up to the invoice's tax", async () => {
    const before = (
      await get(`/accounting/notes/returnable/${invoice}`).expect(200)
    ).body;
    expect(before.items[0]).toMatchObject({
      taxableMinor: '1001',
      leftMinor: '1001',
    });
    const whole = await outstanding(invoice);
    const sent = { idempotencyKey: key() };
    const first = (await note(invoice, '333', sent).expect(201)).body;
    expect((await note(invoice, '333', sent).expect(201)).body).toMatchObject({
      id: first.id,
      replayed: true,
    });
    expect(first.settledMinor).toBe(first.totalMinor);
    expect(BigInt(await outstanding(invoice))).toBe(
      BigInt(whole) - BigInt(first.totalMinor),
    );
    await note(invoice, '669').expect(400);
    const second = (await note(invoice, '668').expect(201)).body;
    for (const v of [first, second]) await balance(v.id);
    expect(BigInt(first.totalMinor) + BigInt(second.totalMinor)).toBe(
      BigInt(whole),
    );
    expect(await outstanding(invoice)).toBe('0');
    await note(invoice, '1').expect(400);

    const gst = (
      await get(
        '/accounting/tax/returns?report=sales-register&from=2026-07-01&to=2026-07-31',
      ).expect(200)
    ).body;
    expect(JSON.stringify(gst.rows)).toContain(first.number);
    const list = (
      await get('/accounting/registers/sales?notesOnly=true').expect(200)
    ).body;
    expect(list.total).toBe(2);
    expect(list.rows[0]).toMatchObject({
      reason: 'return',
      originalNumber: expect.any(String),
    });

    // The invoice cannot be reversed under its notes, and a reversed note frees what it took.
    await reverse(invoice).expect(409);
    const allocations = (
      await raw(
        sql`SELECT id FROM ac_bill_allocations WHERE settlement_voucher_id = ${second.id}::uuid`,
      )
    ).rows as { id: string }[];
    await reverse(second.id).expect(409);
    await post(`/accounting/allocations/${allocations[0].id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    await reverse(second.id).expect(201);
    expect(
      (await get(`/accounting/notes/returnable/${invoice}`).expect(200)).body
        .items[0].leftMinor,
    ).toBe('668');
  });

  it('lets only one of two notes at the same moment take what is left', async () => {
    const both = await Promise.all([
      note(invoice, '500'),
      note(invoice, '500'),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 400]);
  });

  it('cannot be reversed from under a live note, even with nothing allocated', async () => {
    const own = (await post('/accounting/invoices/sales', sale()).expect(201))
      .body.id;
    const made = (await note(own, '100').expect(201)).body;
    const [allocation] = (
      await raw(
        sql`SELECT id FROM ac_bill_allocations WHERE settlement_voucher_id = ${made.id}::uuid`,
      )
    ).rows as { id: string }[];
    await post(`/accounting/allocations/${allocation.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    const refused = await reverse(own).expect(409);
    expect(refused.body.message).toContain('notes against this document');
  });

  it('adds to an invoice by a debit note, which no credit note cap counts', async () => {
    const first = (await post('/accounting/invoices/sales', sale()).expect(201))
      .body as { id: string };
    const more = (over: object = {}) =>
      post(
        '/accounting/invoices/sales',
        sale({ addsToInvoiceId: first.id, ...over }),
      );
    const added = (await more().expect(201)).body as { id: string };
    // It is not itself an invoice to add to, and must be the same customer's and not earlier.
    await more({ addsToInvoiceId: added.id }).expect(400);
    await more({ partyId: vendor.id }).expect(400);
    await more({ date: '2026-04-02' }).expect(400);
    // The invoice cannot be undone from under the note that adds to it.
    await post(`/accounting/vouchers/${first.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409);
    // The whole invoice can still be credited: the debit note has used none of it.
    const { items } = (
      await get(`/accounting/notes/returnable/${first.id}`).expect(200)
    ).body as { items: Array<{ leftMinor: string; taxableMinor: string }> };
    expect(items[0].leftMinor).toBe(items[0].taxableMinor);
  });

  it('takes back from the same cost centres, and refuses a bill that received stock', async () => {
    const centre = async (code: string) =>
      (await post('/accounting/cost-centres', { code, name: code }).expect(201))
        .body.id as string;
    const own = (
      await post(
        '/accounting/invoices/sales',
        sale({
          items: [
            {
              ledgerId: income,
              amountMinor: '1000',
              costCentreId: await centre('north'),
            },
          ],
        }),
      ).expect(201)
    ).body.id;
    const made = (await note(own, '400').expect(201)).body;
    const shares = await raw(
      sql`SELECT amount_minor::text AS n FROM ac_voucher_line_cost_centres WHERE voucher_id = ${made.id}::uuid`,
    );
    expect(shares.rows).toEqual([{ n: '400' }]);

    const clearing = (
      await raw(
        sql`SELECT ledger_id AS id FROM ac_system_ledgers WHERE role = 'stock_received_not_billed'`,
      )
    ).rows[0] as { id: string };
    const bill = (
      await post('/accounting/invoices/purchase', {
        partyId: vendor.id,
        billNo: 'STK-1',
        date: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        items: [{ ledgerId: clearing.id, amountMinor: '500' }],
      })
    ).body;
    // Accounting's own invoice entry may refuse the clearing ledger outright; a note must either way.
    if (bill.id) await note(bill.id, '100').expect(409);
    await get('/accounting/registers/sales?branchId=none').expect(200);
    await get('/accounting/vouchers/list?branchId=none').expect(200);
  });

  it('reverses both sides of reverse charge and refuses the wrong documents', async () => {
    const bill = (
      await post('/accounting/invoices/purchase', {
        partyId: vendor.id,
        billNo: 'RC-9',
        date: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        reverseCharge: true,
        items: [
          {
            ledgerId: expense,
            amountMinor: '50000',
            taxCodeId: codeId['TAX-18'],
          },
        ],
      }).expect(201)
    ).body;
    await note(bill.id, '100', { date: '2026-06-01' }).expect(400);
    const back = (await note(bill.id, '20000').expect(201)).body;
    expect(back.totalMinor).not.toBe('0');
    await balance(back.id);
    const row = (
      await get('/accounting/registers/purchase?notesOnly=true').expect(200)
    ).body.rows[0];
    expect(row).toMatchObject({ value: '-20000', total: '-20000' });
    await note(back.id, '1').expect(400); // a note does not correct a note
    await api().post('/api/v1/accounting/notes').expect(401);
  });
});
