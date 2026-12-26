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

describe('Accounting allocations and ageing (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let tenantDb: TenantDbService;
  let jv: string;
  let suspense: string;
  let customer: { id: string; receivableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const ctx = () => ({ id: tenant.tenantId, schemaName: tenant.schemaName });
  const raw = (q: ReturnType<typeof sql>) =>
    tenantDb
      .withTenantDb(ctx(), (db) => db.execute(q))
      .catch((e: { message: string; cause?: { message?: string } }) => {
        throw new Error(e.cause?.message ?? e.message);
      });

  const invoice = (billNo: string, minor: string, date: string, due: string) =>
    post('/accounting/vouchers', {
      voucherTypeId: jv,
      voucherDate: date,
      currency: 'INR',
      idempotencyKey: key(),
      lines: [
        {
          ledgerId: customer.receivableLedgerId,
          side: 'debit',
          minor,
          bill: { billNo, dueDate: due },
        },
        { ledgerId: suspense, side: 'credit', minor },
      ],
    })
      .expect(201)
      .then((r) => r.body as { id: string; bills: Array<{ id: string }> });
  const receipt = (minor: string, date: string) =>
    post('/accounting/vouchers', {
      voucherTypeId: jv,
      voucherDate: date,
      currency: 'INR',
      idempotencyKey: key(),
      lines: [
        { ledgerId: suspense, side: 'debit', minor },
        { ledgerId: customer.receivableLedgerId, side: 'credit', minor },
      ],
    })
      .expect(201)
      .then((r) => r.body as { id: string });
  const allocate = (
    billId: string,
    voucherId: string,
    minor: string,
    idem = key(),
  ) =>
    post(`/accounting/bills/${billId}/allocate`, {
      settlementVoucherId: voucherId,
      settlementLineNo: 2,
      amountMinor: minor,
      idempotencyKey: idem,
    });
  const bill = async (id: string) =>
    (await get(`/accounting/bills/${id}`).expect(200)).body;
  const unapplied = async (voucherId: string) => {
    const rows = (
      await get(
        `/accounting/settlements?all=true&partyId=${customer.id}`,
      ).expect(200)
    ).body.rows as Array<{ voucherId: string; unappliedMinor: string }>;
    return rows.find((r) => r.voucherId === voucherId)!.unappliedMinor;
  };

  let a: { id: string; bills: Array<{ id: string }> };
  let b: { id: string; bills: Array<{ id: string }> };
  let r1: { id: string };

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
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    memberToken = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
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
    a = await invoice('INV-A', '1000', '2026-06-01', '2026-06-30');
    b = await invoice('INV-B', '500', '2026-06-10', '2026-07-31');
    r1 = await receipt('1200', '2026-07-15');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('lists the receipt as unapplied settlement and reversal lines are not candidates', async () => {
    const rows = (
      await get(`/accounting/settlements?partyId=${customer.id}`).expect(200)
    ).body.rows;
    expect(rows.map((r: { voucherId: string }) => r.voucherId)).toEqual([
      r1.id,
    ]);
    expect(rows[0]).toMatchObject({
      direction: 'receivable',
      amountMinor: '1200',
      unappliedMinor: '1200',
      lineNo: 2,
    });
  });

  it('allocates part of a receipt to a bill, derives the date, and tracks outstanding and unapplied', async () => {
    const res = (await allocate(a.bills[0].id, r1.id, '700').expect(201)).body;
    expect(res.allocations[0]).toMatchObject({
      amountMinor: '700',
      allocatedOn: '2026-07-15',
    });
    expect(await bill(a.bills[0].id)).toMatchObject({
      outstandingMinor: '300',
      allocatedMinor: '700',
      status: 'open',
    });
    expect(await unapplied(r1.id)).toBe('500');
  });

  it('lists applied settlements separately from those with money left', async () => {
    const list = async (show: string) =>
      (
        await get(
          `/accounting/settlements?partyId=${customer.id}&show=${show}`,
        ).expect(200)
      ).body.rows as Array<{ voucherId: string; appliedMinor: string }>;
    expect(await list('applied')).toMatchObject([
      { voucherId: r1.id, appliedMinor: '700' },
    ]);
    expect((await list('unapplied')).map((r) => r.voucherId)).toEqual([r1.id]);
    const advances = (
      await get('/accounting/settlements?advances=true&show=all').expect(200)
    ).body.rows as Array<{ voucherKind: string }>;
    expect(advances.length).toBeGreaterThan(0);
    for (const row of advances)
      expect(['payment', 'receipt']).toContain(row.voucherKind);
    await get('/accounting/settlements?show=other').expect(400);
  });

  it('refuses over-allocation to the bill or the line, and a zero or unknown amount', async () => {
    await allocate(a.bills[0].id, r1.id, '301').expect(409); // bill has 300 left
    await allocate(b.bills[0].id, r1.id, '501').expect(409); // line has 500 left
    await allocate(b.bills[0].id, r1.id, '0').expect(400);
    await allocate(b.bills[0].id, r1.id, '-5').expect(400);
    await allocate(randomUUID(), r1.id, '10').expect(404);
    await post(`/accounting/bills/${b.bills[0].id}/allocate`, {
      settlementVoucherId: r1.id,
      settlementLineNo: 9,
      amountMinor: '10',
      idempotencyKey: key(),
    }).expect(404);
    await post(`/accounting/bills/${b.bills[0].id}/allocate`, {
      settlementVoucherId: r1.id,
      settlementLineNo: 1,
      amountMinor: '10',
      idempotencyKey: key(),
    }).expect(400); // line 1 is not on the party ledger
  });

  it('replays an identical request and refuses the same key for a different one', async () => {
    const idem = key();
    const first = (await allocate(b.bills[0].id, r1.id, '50', idem).expect(201))
      .body;
    const again = (await allocate(b.bills[0].id, r1.id, '50', idem).expect(201))
      .body;
    expect(again.replayed).toBe(true);
    expect(again.allocations[0].id).toBe(first.allocations[0].id);
    expect(await unapplied(r1.id)).toBe('450'); // counted once
    await allocate(b.bills[0].id, r1.id, '60', idem).expect(409);
    await post(`/accounting/allocations/${first.allocations[0].id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201); // put it back
    expect(await unapplied(r1.id)).toBe('500');
  });

  it('auto-allocates oldest due date first and keeps any remainder on account', async () => {
    const res = (
      await post('/accounting/settlements/auto-allocate', {
        settlementVoucherId: r1.id,
        settlementLineNo: 2,
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    expect(
      res.allocations.map((x: { amountMinor: string }) => x.amountMinor),
    ).toEqual(['300', '200']); // A's last 300, then 200 of B
    expect(res.remainderMinor).toBe('0');
    expect(await bill(a.bills[0].id)).toMatchObject({
      outstandingMinor: '0',
      status: 'settled',
    });
    expect(await bill(b.bills[0].id)).toMatchObject({
      outstandingMinor: '300',
      status: 'open',
    });
    expect(await unapplied(r1.id)).toBe('0');
    const none = (
      await post('/accounting/settlements/auto-allocate', {
        settlementVoucherId: r1.id,
        settlementLineNo: 2,
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    expect(none.allocations).toEqual([]);
    const settled = (
      await get('/accounting/bills?status=settled').expect(200)
    ).body.rows.map((x: { billNo: string }) => x.billNo);
    expect(settled).toEqual(['INV-A']);
  });

  it('two concurrent allocations from one 100 line cannot both succeed', async () => {
    const x = await invoice('INV-X', '100', '2026-08-01', '2026-08-31');
    const y = await invoice('INV-Y', '100', '2026-08-01', '2026-08-31');
    const r = await receipt('100', '2026-08-02');
    const results = await Promise.all([
      allocate(x.bills[0].id, r.id, '100'),
      allocate(y.bills[0].id, r.id, '100'),
    ]);
    expect(results.map((q) => q.status).sort()).toEqual([201, 409]);
    expect(await unapplied(r.id)).toBe('0');
  });

  it('reverses an allocation once, never a reversal, and the original stays on the books', async () => {
    const x = await invoice('INV-R', '100', '2026-08-03', '2026-08-31');
    const r = await receipt('100', '2026-08-04');
    const alloc = (await allocate(x.bills[0].id, r.id, '100').expect(201)).body
      .allocations[0];
    const rev = (
      await post(`/accounting/allocations/${alloc.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201)
    ).body.allocation;
    expect(rev).toMatchObject({ reversalOfId: alloc.id, amountMinor: '100' });
    expect(await bill(x.bills[0].id)).toMatchObject({
      outstandingMinor: '100',
      status: 'open',
    });
    await post(`/accounting/allocations/${alloc.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409);
    await post(`/accounting/allocations/${rev.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(400);
    await post(`/accounting/allocations/${randomUUID()}/reverse`, {
      idempotencyKey: key(),
    }).expect(404);
  });

  it("lists a bill's allocations with the undone ones marked, and 404s an unknown bill", async () => {
    const x = await invoice('INV-L', '100', '2026-08-05', '2026-08-31');
    const r = await receipt('100', '2026-08-06');
    const first = (await allocate(x.bills[0].id, r.id, '40').expect(201)).body
      .allocations[0];
    await allocate(x.bills[0].id, r.id, '30').expect(201);
    await post(`/accounting/allocations/${first.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    const list = (
      await get(`/accounting/bills/${x.bills[0].id}/allocations`).expect(200)
    ).body;
    expect(list.allocations).toHaveLength(2); // the originals; the mirror row is not listed on its own
    const undone = list.allocations.find(
      (l: { id: string }) => l.id === first.id,
    );
    expect(undone).toMatchObject({ amountMinor: '40', undoable: false });
    expect(undone.reversedAt).toBeTruthy();
    expect(undone.settlementVoucherNumber).toBeTruthy();
    const live = list.allocations.find(
      (l: { id: string }) => l.id !== first.id,
    );
    expect(live).toMatchObject({
      amountMinor: '30',
      undoable: true,
      reversedAt: null,
    });
    await get(`/accounting/bills/${randomUUID()}/allocations`).expect(404);
  });

  it('a voucher with live allocations cannot be reversed until they are undone', async () => {
    const x = await invoice('INV-V', '100', '2026-08-05', '2026-08-31');
    const r = await receipt('100', '2026-08-06');
    const alloc = (await allocate(x.bills[0].id, r.id, '100').expect(201)).body
      .allocations[0];
    await post(`/accounting/vouchers/${x.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409); // the bill's voucher
    await post(`/accounting/vouchers/${r.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409); // the settlement's voucher
    await post(`/accounting/allocations/${alloc.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    const reversal = (
      await post(`/accounting/vouchers/${x.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    // a reversed bill, and the credit its reversal posted on the party ledger, can never be allocated
    await allocate(x.bills[0].id, r.id, '10').expect(409);
    const other = await invoice('INV-W', '100', '2026-08-07', '2026-08-31');
    await post(`/accounting/bills/${other.bills[0].id}/allocate`, {
      settlementVoucherId: reversal.id,
      settlementLineNo: 1, // the reversal's credit on the party ledger
      amountMinor: '10',
      idempotencyKey: key(),
    }).expect(409);
    const cands = (
      await get(
        `/accounting/settlements?all=true&partyId=${customer.id}`,
      ).expect(200)
    ).body.rows.map((q: { voucherId: string }) => q.voucherId);
    expect(cands).not.toContain(reversal.id);
    expect(cands).not.toContain(x.id);
  });

  it('the database enforces the caps and append-only rule itself', async () => {
    const x = await invoice('INV-D', '100', '2026-08-08', '2026-08-31');
    const r = await receipt('50', '2026-08-09');
    const insert = (amount: number) =>
      raw(sql`INSERT INTO ac_bill_allocations (bill_id, settlement_voucher_id, settlement_line_no, amount_minor, currency, allocated_on, batch_key, request_hash)
      VALUES (${x.bills[0].id}::uuid, ${r.id}::uuid, 2, ${amount}, 'INR', '2026-08-09', ${key()}, repeat('0', 64))`);
    await expect(insert(51)).rejects.toThrow(
      /exceeds the unapplied amount of the settlement line/,
    );
    await expect(insert(101)).rejects.toThrow(/exceeds/);
    await expect(
      raw(sql`INSERT INTO ac_bill_allocations (bill_id, settlement_voucher_id, settlement_line_no, amount_minor, currency, allocated_on, batch_key, request_hash)
      VALUES (${x.bills[0].id}::uuid, ${r.id}::uuid, 1, 10, 'INR', '2026-08-09', ${key()}, repeat('0', 64))`),
    ).rejects.toThrow(/same party/);
    await expect(
      raw(sql`INSERT INTO ac_bill_allocations (bill_id, settlement_voucher_id, settlement_line_no, amount_minor, currency, allocated_on, batch_key, request_hash)
      VALUES (${x.bills[0].id}::uuid, ${r.id}::uuid, 2, 10, 'INR', '2026-01-01', ${key()}, repeat('0', 64))`),
    ).rejects.toThrow(/before the bill or the settlement/);
    await expect(
      raw(sql`UPDATE ac_bill_allocations SET amount_minor = 1`),
    ).rejects.toThrow(/append-only/);
    await expect(raw(sql`DELETE FROM ac_bill_allocations`)).rejects.toThrow(
      /append-only/,
    );
    await expect(raw(sql`TRUNCATE ac_bill_allocations`)).rejects.toThrow(
      /append-only/,
    );
  });

  it('ages receivables as of a date, with default and custom buckets', async () => {
    // Allocations dated 2026-07-15 or later do not count as of 2026-07-01.
    const early = (
      await get('/accounting/reports/ageing?asOf=2026-07-01').expect(200)
    ).body;
    expect(early.buckets).toEqual(['current', '1-30', '31-60', '61-90', '90+']);
    const row = early.rows.find(
      (q: { partyCode: string }) => q.partyCode === 'C001',
    );
    // INV-A (1000, due Jun 30): 1 day past due. INV-B (500, due Jul 31): current. Later invoices are not dated yet.
    expect(row.bucketsMinor.slice(0, 2)).toEqual(['500', '1000']);
    expect(row.totalMinor).toBe('1500');

    const late = (
      await get('/accounting/reports/ageing?asOf=2026-09-30').expect(200)
    ).body;
    const lrow = late.rows.find(
      (q: { partyCode: string }) => q.partyCode === 'C001',
    );
    // INV-A settled; INV-B 300 left, due Jul 31 = 61 days past due; the Aug invoices are 30-60 days past due.
    // The 50 that was allocated and then reversed (the reversal is dated later) still counts as allocated as of
    // Sep 30: 500 - 50 - 200.
    expect(lrow.bucketsMinor[3]).toBe('250');
    expect(
      late.totalsMinor
        .reduce((s: bigint, x: string) => s + BigInt(x), 0n)
        .toString(),
    ).toBe(late.totalMinor);

    const custom = (
      await get(
        '/accounting/reports/ageing?asOf=2026-09-30&edges=10,20',
      ).expect(200)
    ).body;
    expect(custom.buckets).toEqual(['current', '1-10', '11-20', '20+']);
    expect(custom.totalMinor).toBe(late.totalMinor);

    await get('/accounting/reports/ageing?edges=30,10').expect(400);
    await get('/accounting/reports/ageing?asOf=2026-02-30').expect(400);
    await get('/accounting/reports/ageing?direction=sideways').expect(400);
    const payable = (
      await get('/accounting/reports/ageing?direction=payable').expect(200)
    ).body;
    expect(payable.rows).toEqual([]);
  });

  it('ties out: open bills minus unapplied settlements equals the party ledger balance', async () => {
    const open = (
      await get('/accounting/bills?status=open&limit=500').expect(200)
    ).body.rows as Array<{ outstandingMinor: string }>;
    const outstanding = open.reduce(
      (s, x) => s + BigInt(x.outstandingMinor),
      0n,
    );
    const settle = (
      await get(
        `/accounting/settlements?partyId=${customer.id}&limit=500`,
      ).expect(200)
    ).body.rows as Array<{ unappliedMinor: string }>;
    const onAccount = settle.reduce((s, x) => s + BigInt(x.unappliedMinor), 0n);
    const ledger = (
      await get(
        `/accounting/reports/ledger?ledgerId=${customer.receivableLedgerId}`,
      ).expect(200)
    ).body;
    const closing =
      BigInt(ledger.closing.minor) * (ledger.closing.side === 'Cr' ? -1n : 1n);
    expect(outstanding - onAccount).toBe(closing);
  });

  it('is admin-only to change allocations, and readable by a member', async () => {
    const m = (r: request.Test) => auth(r, memberToken);
    await m(api().get('/api/v1/accounting/settlements')).expect(200);
    await m(api().get('/api/v1/accounting/reports/ageing')).expect(200);
    await m(
      api().get(`/api/v1/accounting/bills/${b.bills[0].id}/allocations`),
    ).expect(200);
    await m(api().post(`/api/v1/accounting/bills/${b.bills[0].id}/allocate`))
      .send({
        settlementVoucherId: r1.id,
        settlementLineNo: 2,
        amountMinor: '1',
        idempotencyKey: key(),
      })
      .expect(403);
    await m(api().post('/api/v1/accounting/settlements/auto-allocate'))
      .send({
        settlementVoucherId: r1.id,
        settlementLineNo: 2,
        idempotencyKey: key(),
      })
      .expect(403);
  });
});
