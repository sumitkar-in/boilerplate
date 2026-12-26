import { INestApplication, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { AllocationsService } from '../src/modules/accounting/allocations.service';
import { PostingService } from '../src/modules/accounting/posting.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Voucher = { id: string; bills: Array<{ id: string }> };

describe('Limiting a user to some branches (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let adminToken: string;
  let memberToken: string;
  let memberId: string;
  let adminId: string;
  let jv: string;
  let cash: string;
  let sales: string;
  let rent: string;
  let customer: { id: string; receivableLedgerId: string };
  let a: string;
  let b: string;
  let aVoucher: string;
  let bVoucher: string;
  let noneVoucher: string;
  let aBill: string;
  let bBill: string;
  let receiptInB: Voucher;
  const api = () => request(app.getHttpServer());
  const as = (token: string, r: request.Test) =>
    r.set('Authorization', `Bearer ${token}`);
  const get = (token: string, url: string) =>
    as(token, api().get(`/api/v1${url}`));
  const post = (token: string, url: string, body: object = {}) =>
    as(token, api().post(`/api/v1${url}`)).send(body);
  const put = (token: string, url: string, body: object = {}) =>
    as(token, api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const claim = (token: string) =>
    JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
      sub?: string;
      userId?: string;
    };
  const memberCtx = (): TenantContext => ({
    tenantId: tenant.tenantId,
    tenantSlug: tenant.slug,
    schemaName: tenant.schemaName,
    userId: memberId,
    role: 'member',
    roleKey: 'member',
    permissions: new Set(['org:branches:read']),
    enabledFeatures: new Set(['accounting']),
    sessionType: 'tenant',
    isSuperAdmin: false,
  });
  const group = async (name: string) =>
    (
      await get(
        adminToken,
        `/accounting/groups?search=${encodeURIComponent(name)}`,
      ).expect(200)
    ).body.rows.find((g: { name: string }) => g.name === name).id as string;
  const ledger = async (code: string, nature: string, groupName: string) =>
    (
      await post(adminToken, '/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: await group(groupName),
      }).expect(201)
    ).body.id as string;
  const body = (date: string, lines: object[], branchId?: string): object => ({
    voucherTypeId: jv,
    voucherDate: date,
    currency: 'INR',
    idempotencyKey: key(),
    ...(branchId && { branchId }),
    lines,
  });
  const voucher = (
    date: string,
    lines: object[],
    branchId?: string,
  ): Promise<Voucher> =>
    post(adminToken, '/accounting/vouchers', body(date, lines, branchId))
      .expect(201)
      .then((r) => r.body as Voucher);
  const dr = (ledgerId: string, minor: string, extra: object = {}) => ({
    ledgerId,
    side: 'debit',
    minor,
    ...extra,
  });
  const cr = (ledgerId: string, minor: string) => ({
    ledgerId,
    side: 'credit',
    minor,
  });
  const sale = (billNo: string, minor: string, branchId: string) =>
    voucher(
      '2026-06-08',
      [
        dr(customer.receivableLedgerId, minor, {
          bill: { billNo, dueDate: '2026-07-08' },
        }),
        cr(sales, minor),
      ],
      branchId,
    );

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    const login = async (email: string, password: string) =>
      (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', tenant.slug)
          .send({ email, password })
          .expect(201)
      ).body.accessToken as string;
    adminToken = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    await post(adminToken, '/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    memberToken = await login(email, 'E2eMemberPassw0rd!');
    memberId = claim(memberToken).sub ?? claim(memberToken).userId ?? '';
    adminId = claim(adminToken).sub ?? claim(adminToken).userId ?? '';
    await post(adminToken, '/accounting/chart/seed-default').expect(201);
    await post(adminToken, '/accounting/voucher-types/seed-default').expect(
      201,
    );
    await put(adminToken, '/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);
    jv = (
      await get(adminToken, '/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    cash = await ledger('CASH-1', 'asset', 'Cash');
    sales = await ledger('SAL-1', 'income', 'Sales');
    rent = await ledger('RENT-1', 'expense', 'Operating Expenses');
    customer = (
      await post(adminToken, '/accounting/parties', {
        code: 'C001',
        name: 'Acme',
        kind: 'customer',
      }).expect(201)
    ).body;
    a = (
      await post(adminToken, '/org/branches', {
        code: 'A',
        name: 'Alpha',
      }).expect(201)
    ).body.id;
    b = (
      await post(adminToken, '/org/branches', {
        code: 'B',
        name: 'Beta',
      }).expect(201)
    ).body.id;

    aVoucher = (
      await voucher('2026-05-10', [dr(cash, '1000'), cr(sales, '1000')], a)
    ).id;
    await voucher('2026-06-05', [dr(rent, '300'), cr(cash, '300')], a);
    const aInv = await sale('INV-A', '700', a);
    aBill = aInv.bills[0].id;
    bVoucher = (
      await voucher('2026-05-12', [dr(cash, '2500'), cr(sales, '2500')], b)
    ).id;
    const bInv = await sale('INV-B', '400', b);
    bBill = bInv.bills[0].id;
    receiptInB = await voucher(
      '2026-06-20',
      [dr(cash, '700'), cr(customer.receivableLedgerId, '700')],
      b,
    );
    noneVoucher = (
      await voucher('2026-06-11', [dr(rent, '100'), cr(cash, '100')])
    ).id;
    await put(adminToken, `/org/users/${memberId}/branches`, {
      branchIds: [a],
    }).expect(200);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('tells a user whether they are limited, and to which branches', async () => {
    expect(
      (await get(memberToken, '/org/me/branches').expect(200)).body,
    ).toEqual({
      restricted: true,
      branchIds: [a],
    });
    expect(
      (await get(adminToken, '/org/me/branches').expect(200)).body.restricted,
    ).toBe(false);
  });

  it('lists and opens only the vouchers of the assigned branch', async () => {
    const mine = (await get(memberToken, '/accounting/vouchers').expect(200))
      .body;
    expect(mine.total).toBe(3);
    const all = (await get(adminToken, '/accounting/vouchers').expect(200))
      .body;
    expect(all.total).toBe(7);
    await get(memberToken, `/accounting/vouchers/${aVoucher}`).expect(200);
    // outside the list, and without a branch, a voucher does not exist for them
    await get(memberToken, `/accounting/vouchers/${bVoucher}`).expect(404);
    await get(memberToken, `/accounting/vouchers/${noneVoucher}`).expect(404);
    await get(adminToken, `/accounting/vouchers/${bVoucher}`).expect(200);
  });

  it('limits the day book, ledger report and trial balance to their branch, whatever filter they ask for', async () => {
    const book = (q: string) =>
      get(memberToken, `/accounting/reports/day-book${q}`)
        .expect(200)
        .then((r) => r.body.total as number);
    expect(await book('')).toBe(3);
    expect(await book(`?branchId=${b}`)).toBe(0);
    expect(await book('?branchId=none')).toBe(0);

    const tb = (
      await get(memberToken, '/accounting/reports/trial-balance').expect(200)
    ).body;
    expect(tb.balanced).toBe(true);
    const cashRow = tb.rows.find((r: { code: string }) => r.code === 'CASH-1');
    expect(cashRow.closingDebitMinor).toBe('700');
    expect(tb.rows.some((r: { code: string }) => r.code === 'RENT-1')).toBe(
      true,
    );
    const other = (
      await get(
        memberToken,
        `/accounting/reports/trial-balance?branchId=${b}`,
      ).expect(200)
    ).body;
    expect(other.totals.debitMinor).toBe('0');

    const led = (
      await get(
        memberToken,
        `/accounting/reports/ledger?ledgerId=${cash}&from=2026-06-01&to=2026-06-30`,
      ).expect(200)
    ).body;
    expect(led.opening).toMatchObject({ minor: '1000', side: 'Dr' });
    expect(led.closing).toMatchObject({ minor: '700', side: 'Dr' });
    const adminLed = (
      await get(
        adminToken,
        `/accounting/reports/ledger?ledgerId=${cash}&from=2026-06-01&to=2026-06-30`,
      ).expect(200)
    ).body;
    expect(adminLed.closing.minor).not.toBe('700');
  });

  it('limits the statements to their branch, and they balance', async () => {
    const pl = (
      await get(memberToken, '/accounting/reports/profit-loss').expect(200)
    ).body;
    // Alpha: sales 1000 + 700, rent 300; the unassigned rent and Beta's sales are not theirs.
    expect(pl.profitMinor).toBe('1400');
    const bs = (
      await get(memberToken, '/accounting/reports/balance-sheet').expect(200)
    ).body;
    expect(bs.balanced).toBe(true);
    expect(bs.profitToDateMinor).toBe('1400');
  });

  it('shows them a dashboard added up from their branch only', async () => {
    const range = 'from=2026-04-01&to=2027-03-31';
    const board = (
      await get(memberToken, `/accounting/reports/dashboard?${range}`).expect(
        200,
      )
    ).body;
    const own = (
      await get(
        adminToken,
        `/accounting/reports/profit-loss?${range}&branchId=${a}`,
      ).expect(200)
    ).body;
    const all = (
      await get(adminToken, `/accounting/reports/profit-loss?${range}`).expect(
        200,
      )
    ).body;
    expect(board.incomeMinor).toBe(own.income.totalMinor);
    expect(board.profitMinor).toBe(own.profitMinor);
    expect(board.incomeMinor).not.toBe(all.income.totalMinor);
  });

  it('shows the by-branch reports with only their branches, and no unassigned column', async () => {
    const mine = (
      await get(
        memberToken,
        '/accounting/reports/by-branch/profit-loss',
      ).expect(200)
    ).body;
    expect(mine.branches.map((c: { key: string }) => c.key)).toEqual([a]);
    expect(mine.profit.byBranch).toEqual({ [a]: '1400' });
    expect(mine.profit.totalMinor).toBe('1400');
    const tb = (
      await get(
        memberToken,
        '/accounting/reports/by-branch/trial-balance',
      ).expect(200)
    ).body;
    expect(tb.balanced).toBe(true);
    const admin = (
      await get(adminToken, '/accounting/reports/by-branch/profit-loss').expect(
        200,
      )
    ).body;
    expect(
      admin.branches.map((c: { code: string }) => c.code).slice(-2),
    ).toEqual(['MAIN', 'none']);
  });

  it('shows only the bills and ageing of their branch, and hides the others as not found', async () => {
    const bills = (
      await get(memberToken, '/accounting/bills?status=all').expect(200)
    ).body;
    expect(bills.rows.map((r: { id: string }) => r.id)).toEqual([aBill]);
    await get(memberToken, `/accounting/bills/${aBill}`).expect(200);
    await get(memberToken, `/accounting/bills/${bBill}`).expect(404);
    await get(memberToken, `/accounting/bills/${bBill}/allocations`).expect(
      404,
    );
    expect(
      (await get(adminToken, '/accounting/bills?status=all').expect(200)).body
        .total,
    ).toBe(2);
    expect(
      (
        await get(
          memberToken,
          '/accounting/reports/ageing?asOf=2026-06-30',
        ).expect(200)
      ).body.totalMinor,
    ).toBe('700');
    expect(
      (
        await get(
          adminToken,
          '/accounting/reports/ageing?asOf=2026-06-30',
        ).expect(200)
      ).body.totalMinor,
    ).toBe('1100');
  });

  it('hides a receipt posted in another branch from their settlements', async () => {
    const mine = (
      await get(memberToken, '/accounting/settlements?all=true').expect(200)
    ).body;
    expect(mine.total).toBe(0);
    const all = (
      await get(adminToken, '/accounting/settlements?all=true').expect(200)
    ).body;
    expect(all.rows.map((r: { voucherId: string }) => r.voucherId)).toEqual([
      receiptInB.id,
    ]);
  });

  it('lets them post only to their own branch, and they must name one', async () => {
    const lines = [dr(cash, '50'), cr(sales, '50')];
    await post(
      memberToken,
      '/accounting/vouchers',
      body('2026-06-12', lines, b),
    ).expect(403);
    await post(
      memberToken,
      '/accounting/vouchers',
      body('2026-06-12', lines),
    ).expect(403);
    await post(
      memberToken,
      '/accounting/vouchers',
      body('2026-06-12', lines, a),
    ).expect(201);
  });

  it("refuses to act on another branch's vouchers, bills and allocations as not found", async () => {
    const posting = app.get(PostingService);
    await expect(
      posting.reverse(memberCtx(), bVoucher, { idempotencyKey: key() }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      posting.reverse(memberCtx(), noneVoucher, { idempotencyKey: key() }),
    ).rejects.toBeInstanceOf(NotFoundException);
    const alloc = app.get(AllocationsService);
    // their bill, but the receipt was posted in a branch they cannot see
    await expect(
      alloc.allocate(memberCtx(), aBill, {
        settlementVoucherId: receiptInB.id,
        settlementLineNo: 2,
        amountMinor: '700',
        idempotencyKey: key(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      alloc.autoAllocate(memberCtx(), {
        settlementVoucherId: receiptInB.id,
        settlementLineNo: 2,
        idempotencyKey: key(),
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    // an administrator can do the same
    await post(adminToken, `/accounting/bills/${aBill}/allocate`, {
      settlementVoucherId: receiptInB.id,
      settlementLineNo: 2,
      amountMinor: '700',
      idempotencyKey: key(),
    }).expect(201);
  });

  it('never limits a user who holds the bypass permission, even when they are assigned branches', async () => {
    await put(adminToken, `/org/users/${adminId}/branches`, {
      branchIds: [a],
    }).expect(200);
    expect(
      (await get(adminToken, '/org/me/branches').expect(200)).body.restricted,
    ).toBe(false);
    expect(
      (await get(adminToken, '/accounting/vouchers').expect(200)).body.total,
    ).toBeGreaterThanOrEqual(7);
  });

  it('lets only an administrator manage who is limited, and checks what it is given', async () => {
    await put(memberToken, `/org/users/${memberId}/branches`, {
      branchIds: [],
    }).expect(403);
    await get(memberToken, `/org/users/${adminId}/branches`).expect(403);
    await put(adminToken, `/org/users/${memberId}/branches`, {
      branchIds: [randomUUID()],
    }).expect(400);
    await put(adminToken, `/org/users/${memberId}/branches`, {
      branchIds: ['nope'],
    }).expect(400);
    await put(adminToken, '/org/users/not-a-uuid/branches', {
      branchIds: [],
    }).expect(400);
    const listed = (
      await get(adminToken, `/org/users/${memberId}/branches`).expect(200)
    ).body;
    expect(listed.branches.map((x: { id: string }) => x.id)).toEqual([a]);
  });

  it('removes the limit when the list is cleared', async () => {
    await put(adminToken, `/org/users/${memberId}/branches`, {
      branchIds: [],
    }).expect(200);
    expect(
      (await get(memberToken, '/org/me/branches').expect(200)).body.restricted,
    ).toBe(false);
    expect(
      (await get(memberToken, '/accounting/vouchers').expect(200)).body.total,
    ).toBeGreaterThanOrEqual(7);
    await get(memberToken, `/accounting/vouchers/${bVoucher}`).expect(200);
  });
});
