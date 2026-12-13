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

describe('Accounting bills (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let tenantDb: TenantDbService;
  let jv: string;
  let suspense: string;
  let customer: { id: string; receivableLedgerId: string };
  let vendor: { id: string; payableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const ctx = () => ({ id: tenant.tenantId, schemaName: tenant.schemaName });
  const raw = (q: ReturnType<typeof sql>) =>
    tenantDb
      .withTenantDb(ctx(), (db) => db.execute(q))
      .catch((e: { message: string; cause?: { message?: string } }) => {
        throw new Error(e.cause?.message ?? e.message);
      });
  const key = () => `k-${randomUUID()}`;
  const invoice = (
    over: Record<string, unknown> = {},
    bill: object | null = { billNo: 'INV-1', dueDate: '2026-07-01' },
  ) => ({
    voucherTypeId: jv,
    voucherDate: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    lines: [
      {
        ledgerId: customer.receivableLedgerId,
        side: 'debit',
        minor: '118000',
        ...(bill ? { bill } : {}),
      },
      { ledgerId: suspense, side: 'credit', minor: '118000' },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
    jv = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    suspense = (
      await get('/accounting/ledgers?search=SYS-SUSPENSE').expect(200)
    ).body.rows[0].id;
    customer = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Acme',
        kind: 'customer',
      }).expect(201)
    ).body;
    vendor = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Bolt',
        kind: 'vendor',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('a debit to a customer ledger with a bill block creates a receivable bill from the line', async () => {
    const body = invoice();
    const res = (await post('/accounting/vouchers', body).expect(201)).body;
    expect(res.bills).toHaveLength(1);
    expect(res.bills[0]).toMatchObject({
      partyId: customer.id,
      direction: 'receivable',
      billNo: 'INV-1',
      billDate: '2026-06-01',
      dueDate: '2026-07-01',
      currency: 'INR',
      amountMinor: '118000',
      lineNo: 1,
    });
    const list = (await get('/accounting/bills').expect(200)).body;
    expect(list.rows[0]).toMatchObject({
      partyCode: 'C001',
      direction: 'receivable',
      status: 'open',
      outstandingMinor: '118000',
      voucherNumber: res.number,
    });
  });

  it('a credit to a vendor ledger creates a payable bill, due on the bill date by default', async () => {
    const res = (
      await post('/accounting/vouchers', {
        voucherTypeId: jv,
        voucherDate: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        lines: [
          { ledgerId: suspense, side: 'debit', minor: '5000' },
          {
            ledgerId: vendor.payableLedgerId,
            side: 'credit',
            minor: '5000',
            bill: { billNo: 'SUP-77' },
          },
        ],
      }).expect(201)
    ).body;
    expect(res.bills[0]).toMatchObject({
      direction: 'payable',
      dueDate: '2026-06-02',
      lineNo: 2,
      amountMinor: '5000',
    });
  });

  it('refuses a bill on the wrong side, a non-party ledger, a bad due date or a bad number', async () => {
    const wrongSide = invoice();
    wrongSide.lines = [
      { ledgerId: suspense, side: 'debit', minor: '100' },
      {
        ledgerId: customer.receivableLedgerId,
        side: 'credit',
        minor: '100',
        bill: { billNo: 'X1' },
      },
    ];
    await post('/accounting/vouchers', wrongSide).expect(400);
    const notParty = invoice();
    notParty.lines = [
      {
        ledgerId: suspense,
        side: 'debit',
        minor: '100',
        bill: { billNo: 'X2' },
      },
      { ledgerId: customer.receivableLedgerId, side: 'credit', minor: '100' },
    ];
    await post('/accounting/vouchers', notParty).expect(400);
    await post(
      '/accounting/vouchers',
      invoice({}, { billNo: 'X3', dueDate: '2026-05-31' }),
    ).expect(400);
    await post(
      '/accounting/vouchers',
      invoice({}, { billNo: 'X4', dueDate: '2026-02-30' }),
    ).expect(400);
    await post('/accounting/vouchers', invoice({}, { billNo: '   ' })).expect(
      400,
    );
    await post(
      '/accounting/vouchers',
      invoice({}, { billNo: 'x'.repeat(65) }),
    ).expect(400);
    await post(
      '/accounting/vouchers',
      invoice({}, { billNo: 'X5', partyId: randomUUID() }),
    ).expect(400); // nothing from the client but number and due date
  });

  it('a failed bill leaves no voucher behind and does not burn a number', async () => {
    const before = (await get('/accounting/vouchers?limit=1').expect(200)).body
      .total;
    await post('/accounting/vouchers', invoice({}, { billNo: 'INV-1' })).expect(
      409,
    ); // duplicate number
    expect(
      (await get('/accounting/vouchers?limit=1').expect(200)).body.total,
    ).toBe(before);
  });

  it('refuses a duplicate bill number per party and direction, ignoring case and spaces', async () => {
    await post(
      '/accounting/vouchers',
      invoice({}, { billNo: ' inv-1 ' }),
    ).expect(409);
    // the same number is fine for another party
    const other = (
      await post('/accounting/parties', {
        code: 'C002',
        name: 'Other',
        kind: 'customer',
      }).expect(201)
    ).body;
    const v = invoice({}, { billNo: 'INV-1' });
    v.lines[0].ledgerId = other.receivableLedgerId;
    await post('/accounting/vouchers', v).expect(201);
  });

  it('replays the same request with the same bills, and refuses the same key with a different bill', async () => {
    const body = invoice({}, { billNo: 'INV-RT', dueDate: '2026-08-01' });
    const first = (await post('/accounting/vouchers', body).expect(201)).body;
    const again = (await post('/accounting/vouchers', body).expect(201)).body;
    expect(again.replayed).toBe(true);
    expect(again.bills.map((b: { id: string }) => b.id)).toEqual(
      first.bills.map((b: { id: string }) => b.id),
    );
    await post('/accounting/vouchers', {
      ...body,
      lines: [
        {
          ...body.lines[0],
          bill: { billNo: 'INV-OTHER', dueDate: '2026-08-01' },
        },
        body.lines[1],
      ],
    }).expect(409);
  });

  it('a voucher without bills still replays after bills were introduced', async () => {
    const plain = invoice({}, null);
    const first = (await post('/accounting/vouchers', plain).expect(201)).body;
    expect(first.bills).toEqual([]);
    const again = (await post('/accounting/vouchers', plain).expect(201)).body;
    expect(again).toMatchObject({ replayed: true, id: first.id });
  });

  it('a reversal creates no bills and leaves the bill with nothing outstanding', async () => {
    const v = (
      await post(
        '/accounting/vouchers',
        invoice({}, { billNo: 'INV-REV' }),
      ).expect(201)
    ).body;
    const rev = (
      await post(`/accounting/vouchers/${v.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    expect(rev.bills).toEqual([]);
    const bill = (await get(`/accounting/bills/${v.bills[0].id}`).expect(200))
      .body;
    expect(bill).toMatchObject({
      status: 'reversed',
      outstandingMinor: '0',
      amountMinor: '118000',
    });
    const open = (
      await get(`/accounting/bills?status=open&partyId=${customer.id}`).expect(
        200,
      )
    ).body.rows;
    expect(open.map((b: { billNo: string }) => b.billNo)).not.toContain(
      'INV-REV',
    );
    expect(
      (
        await get('/accounting/bills?status=reversed').expect(200)
      ).body.rows.map((b: { billNo: string }) => b.billNo),
    ).toContain('INV-REV');
  });

  it('refuses new bills for an inactive party', async () => {
    const p = (
      await post('/accounting/parties', {
        code: 'C003',
        name: 'Dormant',
        kind: 'customer',
      }).expect(201)
    ).body;
    await api()
      .patch(`/api/v1/accounting/parties/${p.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false })
      .expect(200);
    const v = invoice({}, { billNo: 'D1' });
    v.lines[0].ledgerId = p.receivableLedgerId;
    await post('/accounting/vouchers', v).expect(400);
  });

  it('filters and pages bills on the server', async () => {
    const payable = (
      await get('/accounting/bills?direction=payable').expect(200)
    ).body;
    expect(payable.rows.map((b: { billNo: string }) => b.billNo)).toEqual([
      'SUP-77',
    ]);
    const page = (await get('/accounting/bills?limit=1&offset=1').expect(200))
      .body;
    expect(page.rows).toHaveLength(1);
    expect(page.total).toBeGreaterThan(2);
    await get('/accounting/bills?direction=sideways').expect(400);
    await get('/accounting/bills?limit=501').expect(400);
    await get(`/accounting/bills/${randomUUID()}`).expect(404);
  });

  it('the database rejects a mismatched bill, a non-party ledger, and any change', async () => {
    const voucherRow = (
      await raw(sql`SELECT v.id, l.line_no FROM ac_vouchers v JOIN ac_voucher_lines l ON l.voucher_id = v.id
      WHERE l.ledger_id = ${customer.receivableLedgerId}::uuid AND l.debit_minor = 118000 LIMIT 1`)
    ).rows[0] as { id: string; line_no: number };
    const insert = (
      amount: number,
      partyId: string,
      dir = 'receivable',
      no = key(),
    ) =>
      raw(sql`INSERT INTO ac_bills (party_id, direction, voucher_id, line_no, bill_no, bill_date, due_date, currency, amount_minor)
        SELECT ${partyId}::uuid, ${dir}, ${voucherRow.id}::uuid, ${voucherRow.line_no}, ${no}, v.voucher_date, v.voucher_date, 'INR', ${amount}
        FROM ac_vouchers v WHERE v.id = ${voucherRow.id}::uuid`);
    await expect(insert(1, customer.id)).rejects.toThrow(
      /amount and currency/i,
    ); // the trigger runs before the unique check
    await expect(insert(118000, vendor.id, 'payable')).rejects.toThrow(
      /own payable ledger/i,
    );
    const bill = (await raw(sql`SELECT id FROM ac_bills LIMIT 1`)).rows[0] as {
      id: string;
    };
    await expect(
      raw(sql`UPDATE ac_bills SET bill_no = 'Z' WHERE id = ${bill.id}::uuid`),
    ).rejects.toThrow(/immutable/);
    await expect(
      raw(sql`DELETE FROM ac_bills WHERE id = ${bill.id}::uuid`),
    ).rejects.toThrow(/immutable/);
    await expect(raw(sql`TRUNCATE ac_bills CASCADE`)).rejects.toThrow(
      /immutable/,
    );
  });

  it('keeps party ledgers managed by the party', async () => {
    await api()
      .patch(`/api/v1/accounting/ledgers/${customer.receivableLedgerId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Renamed directly' })
      .expect(409);
    await api()
      .delete(`/api/v1/accounting/ledgers/${customer.receivableLedgerId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);
  });

  it('is readable by a member', async () => {
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    const member = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken;
    await api()
      .get('/api/v1/accounting/bills')
      .set('Authorization', `Bearer ${member}`)
      .expect(200);
  });
});
