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

type Money = { debitMinor: string; creditMinor: string };

describe('Branch-wise reports, bills and settlements (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let jv: string;
  let cash: string;
  let sales: string;
  let rent: string;
  let customer: { id: string; receivableLedgerId: string };
  let a: string;
  let b: string;
  let aBill: string;
  let receiptInB: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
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
  const voucher = (
    date: string,
    lines: object[],
    branchId?: string,
  ): Promise<{ id: string; bills: Array<{ id: string }> }> =>
    post('/accounting/vouchers', {
      voucherTypeId: jv,
      voucherDate: date,
      currency: 'INR',
      idempotencyKey: key(),
      ...(branchId && { branchId }),
      lines,
    })
      .expect(201)
      .then((r) => r.body);
  const dr = (ledgerId: string, minor: string, extra: object = {}) => ({
    ledgerId,
    side: 'debit',
    minor,
    ...extra,
  });
  const cr = (ledgerId: string, minor: string, extra: object = {}) => ({
    ledgerId,
    side: 'credit',
    minor,
    ...extra,
  });
  const tb = (qs = '') =>
    get(`/accounting/reports/trial-balance${qs}`)
      .expect(200)
      .then((r) => r.body);
  const sum = (xs: string[]) => xs.reduce((s, x) => s + BigInt(x), 0n);

  beforeAll(async () => {
    app = await createTestApp();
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
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
    jv = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    cash = await ledger('CASH-1', 'asset', 'Cash');
    sales = await ledger('SAL-1', 'income', 'Sales');
    rent = await ledger('RENT-1', 'expense', 'Operating Expenses');
    customer = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Acme',
        kind: 'customer',
      }).expect(201)
    ).body;
    a = (await post('/org/branches', { code: 'A', name: 'Alpha' }).expect(201))
      .body.id;
    b = (await post('/org/branches', { code: 'B', name: 'Beta' }).expect(201))
      .body.id;

    // Alpha: cash sale 1000 in May, rent 300 in June, and a credit sale of 700 (a bill) in June.
    await voucher('2026-05-10', [dr(cash, '1000'), cr(sales, '1000')], a);
    await voucher('2026-06-05', [dr(rent, '300'), cr(cash, '300')], a);
    const inv = await voucher(
      '2026-06-08',
      [
        dr(customer.receivableLedgerId, '700', {
          bill: { billNo: 'INV-A1', dueDate: '2026-07-08' },
        }),
        cr(sales, '700'),
      ],
      a,
    );
    aBill = inv.bills[0].id;
    // Beta: cash sale 2500 in May, rent 900 in June, and the customer's receipt of 700 for Alpha's bill.
    await voucher('2026-05-12', [dr(cash, '2500'), cr(sales, '2500')], b);
    await voucher('2026-06-09', [dr(rent, '900'), cr(cash, '900')], b);
    receiptInB = (
      await voucher(
        '2026-06-20',
        [dr(cash, '700'), cr(customer.receivableLedgerId, '700')],
        b,
      )
    ).id;
    // No branch: rent 400 in June.
    await voucher('2026-06-11', [dr(rent, '400'), cr(cash, '400')]);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('balances the trial balance of each branch and of the unassigned vouchers on their own', async () => {
    for (const f of [`branchId=${a}`, `branchId=${b}`, 'branchId=none']) {
      const t = await tb(`?${f}`);
      expect(t.balanced).toBe(true);
      expect(t.totals.debitMinor).toBe(t.totals.creditMinor);
    }
  });

  it('adds up: each ledger movement across branches and unassigned equals the consolidated figure', async () => {
    const all = await tb();
    const parts = await Promise.all(
      [`?branchId=${a}`, `?branchId=${b}`, '?branchId=none'].map(tb),
    );
    expect(all.balanced).toBe(true);
    const total = (r: { totals: Money }[], k: keyof Money) =>
      sum(r.map((x) => x.totals[k]));
    expect(total(parts, 'debitMinor')).toBe(BigInt(all.totals.debitMinor));
    const cashRow = (t: {
      rows: Array<{ code: string; debitMinor: string }>;
    }) => t.rows.find((r) => r.code === 'CASH-1')?.debitMinor ?? '0';
    expect(sum(parts.map(cashRow))).toBe(BigInt(cashRow(all)));
  });

  it('keeps opening plus movement equal to closing on a ledger report of one branch', async () => {
    const rep = (
      await get(
        `/accounting/reports/ledger?ledgerId=${cash}&from=2026-06-01&to=2026-06-30&branchId=${a}`,
      ).expect(200)
    ).body;
    // Alpha's cash: +1000 in May (opening), -300 in June.
    expect(rep.opening).toMatchObject({ minor: '1000', side: 'Dr' });
    expect(rep.periodCreditMinor).toBe('300');
    expect(rep.closing).toMatchObject({ minor: '700', side: 'Dr' });
    expect(rep.total).toBe(1);
  });

  it('filters the day book by branch and by none', async () => {
    const count = async (f: string) =>
      (await get(`/accounting/reports/day-book${f}`).expect(200)).body.total;
    expect(await count('')).toBe(7);
    expect(await count(`?branchId=${a}`)).toBe(3);
    expect(await count(`?branchId=${b}`)).toBe(3);
    expect(await count('?branchId=none')).toBe(1);
  });

  it('gives each branch a balanced balance sheet, and the profits add up to the whole', async () => {
    const sheet = (f: string) =>
      get(`/accounting/reports/balance-sheet${f}`)
        .expect(200)
        .then((r) => r.body);
    const parts = await Promise.all(
      [`?branchId=${a}`, `?branchId=${b}`, '?branchId=none'].map(sheet),
    );
    for (const p of parts) expect(p.balanced).toBe(true);
    const whole = await sheet('');
    expect(whole.balanced).toBe(true);
    expect(sum(parts.map((p) => p.profitToDateMinor))).toBe(
      BigInt(whole.profitToDateMinor),
    );
    // Alpha: income 1700, rent 300.
    expect(parts[0].profitToDateMinor).toBe('1400');
  });

  it('gives each branch its own profit and loss', async () => {
    const pl = (f: string) =>
      get(`/accounting/reports/profit-loss${f}`)
        .expect(200)
        .then((r) => r.body);
    expect((await pl(`?branchId=${a}`)).profitMinor).toBe('1400');
    expect((await pl(`?branchId=${b}`)).profitMinor).toBe('1600');
    expect((await pl('?branchId=none')).profitMinor).toBe('-400');
    expect((await pl('')).profitMinor).toBe('2600');
  });

  it('puts a bill in the branch of the voucher that raised it, even when another branch settles it', async () => {
    const bills = async (f: string) =>
      (await get(`/accounting/bills?status=all${f}`).expect(200)).body;
    const inA = await bills(`&branchId=${a}`);
    expect(inA.total).toBe(1);
    expect(inA.rows[0]).toMatchObject({ id: aBill, branchId: a });
    expect((await bills(`&branchId=${b}`)).total).toBe(0);
    expect((await bills('&branchId=none')).total).toBe(0);

    // The receipt was posted in Beta: it is a settlement of Beta, not of Alpha.
    const settle = async (f: string) =>
      (await get(`/accounting/settlements?all=true${f}`).expect(200)).body;
    expect(
      (await settle(`&branchId=${b}`)).rows.map(
        (r: { voucherId: string }) => r.voucherId,
      ),
    ).toEqual([receiptInB]);
    expect((await settle(`&branchId=${a}`)).total).toBe(0);
  });

  it("ages Alpha's bill under Alpha until it is settled, even across branches", async () => {
    const ageing = (f: string) =>
      get(`/accounting/reports/ageing?asOf=2026-06-30${f}`)
        .expect(200)
        .then((r) => r.body);
    const before = await ageing(`&branchId=${a}`);
    expect(before.totalMinor).toBe('700');
    expect((await ageing(`&branchId=${b}`)).totalMinor).toBe('0');
    await post(`/accounting/bills/${aBill}/allocate`, {
      settlementVoucherId: receiptInB,
      settlementLineNo: 2,
      amountMinor: '700',
      idempotencyKey: key(),
    }).expect(201);
    expect((await ageing(`&branchId=${a}`)).totalMinor).toBe('0');
  });

  it('shows profit and loss with a column per branch and a consolidated total', async () => {
    const r = (
      await get('/accounting/reports/by-branch/profit-loss').expect(200)
    ).body;
    expect(r.branches.map((c: { code: string }) => c.code)).toEqual([
      'A',
      'B',
      'MAIN',
      'none',
    ]);
    // The default branch nobody posted to is a column of zeroes.
    const main = r.branches.find(
      (c: { code: string }) => c.code === 'MAIN',
    ).key;
    expect(r.profit.byBranch).toEqual({
      [main]: '0',
      [a]: '1400',
      [b]: '1600',
      none: '-400',
    });
    expect(r.profit.totalMinor).toBe('2600');
    // every row's columns add up to its total, and the totals row ties to the unfiltered report
    for (const row of [...r.income, ...r.expense]) {
      expect(sum(Object.values<string>(row.byBranch))).toBe(
        BigInt(row.totalMinor),
      );
    }
    const whole = (await get('/accounting/reports/profit-loss').expect(200))
      .body;
    expect(r.profit.totalMinor).toBe(whole.profitMinor);
    const sales = r.income.find((x: { code: string }) => x.code === 'SAL-1');
    expect(sales.byBranch).toEqual({
      [a]: '1700',
      [b]: '2500',
      [main]: '0',
      none: '0',
    });
    // a date range limits every column
    const june = (
      await get(
        '/accounting/reports/by-branch/profit-loss?from=2026-06-01&to=2026-06-30',
      ).expect(200)
    ).body;
    expect(june.profit.byBranch).toEqual({
      [main]: '0',
      [a]: '400',
      [b]: '-900',
      none: '-400',
    });
  });

  it('shows the trial balance per branch, balanced in every column', async () => {
    const r = (
      await get('/accounting/reports/by-branch/trial-balance').expect(200)
    ).body;
    expect(r.balanced).toBe(true);
    const main = r.branches.find(
      (c: { code: string }) => c.code === 'MAIN',
    ).key;
    expect(r.totals.byBranch).toEqual({
      [a]: '0',
      [b]: '0',
      [main]: '0',
      none: '0',
    });
    const cashRow = r.rows.find((x: { code: string }) => x.code === 'CASH-1');
    expect(cashRow.byBranch).toEqual({
      [a]: '700',
      [b]: '2300',
      [main]: '0',
      none: '-400',
    });
    await get(
      '/accounting/reports/by-branch/trial-balance?branchId=' + a,
    ).expect(400);
  });

  it('refuses a malformed branch filter', async () => {
    await get('/accounting/reports/trial-balance?branchId=nope').expect(400);
    await get('/accounting/bills?branchId=nope').expect(400);
  });
});
