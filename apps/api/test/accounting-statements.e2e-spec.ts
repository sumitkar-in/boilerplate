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

describe('Financial statements (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let typeId: string;
  let debit: string;
  let credit: string;
  const api = () => request(app.getHttpServer());
  const as = (t: string) => (r: request.Test) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => as(token)(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    as(token)(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    as(token)(api().put(`/api/v1${url}`)).send(body);
  // Drizzle wraps the Postgres error; surface the trigger's own message (on `cause`).
  const key = () => `k-${randomUUID()}`;
  const voucher = (over: Record<string, unknown> = {}) => ({
    voucherTypeId: typeId,
    voucherDate: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    lines: [
      { ledgerId: debit, side: 'debit', minor: '100' },
      { ledgerId: credit, side: 'credit', minor: '100' },
    ],
    ...over,
  });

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
    const memberEmail = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email: memberEmail,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    memberToken = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: memberEmail, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    typeId = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    const ledgers = (
      await get('/accounting/ledgers?search=SYS-&limit=50').expect(200)
    ).body.rows as Array<{ id: string; code: string }>;
    debit = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    credit = ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  let cash: string;
  let sales: string;
  let rent: string;
  let capital: string;
  const ledger = async (code: string, nature: string, groupName: string) => {
    const groups = (
      await get(
        `/accounting/groups?search=${encodeURIComponent(groupName)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: groups.find((g) => g.name === groupName)!.id,
      }).expect(201)
    ).body.id as string;
  };
  const jv = (
    date: string,
    lines: Array<[string, 'debit' | 'credit', string]>,
  ) =>
    post(
      '/accounting/vouchers',
      voucher({
        voucherDate: date,
        lines: lines.map(([ledgerId, side, minor]) => ({
          ledgerId,
          side,
          minor,
        })),
      }),
    ).expect(201);

  it('sets up a small set of books across two months', async () => {
    cash = await ledger('CASH-S', 'asset', 'Cash');
    sales = await ledger('SALES-S', 'income', 'Sales');
    rent = await ledger('RENT-S', 'expense', 'Cost of Sales');
    capital = await ledger('CAP-S', 'equity', 'Capital and Equity');
    await jv('2026-04-01', [
      [cash, 'debit', '500000'],
      [capital, 'credit', '500000'],
    ]);
    await jv('2026-04-10', [
      [cash, 'debit', '100000'],
      [sales, 'credit', '100000'],
    ]);
    await jv('2026-05-05', [
      [rent, 'debit', '30000'],
      [cash, 'credit', '30000'],
    ]);
    await jv('2026-05-20', [
      [cash, 'debit', '40000'],
      [sales, 'credit', '40000'],
    ]);
  });

  it('profit and loss covers only the period asked for', async () => {
    const all = (await get('/accounting/reports/profit-loss').expect(200)).body;
    expect(all.income.totalMinor).toBe('140000');
    expect(all.expense.totalMinor).toBe('30000');
    expect(all.profitMinor).toBe('110000');
    expect(all.currency).toBe('INR');
    const may = (
      await get(
        '/accounting/reports/profit-loss?from=2026-05-01&to=2026-05-31',
      ).expect(200)
    ).body;
    expect(may.income.totalMinor).toBe('40000');
    expect(may.expense.totalMinor).toBe('30000');
    expect(may.profitMinor).toBe('10000');
    const names = JSON.stringify(may.income.groups);
    expect(names).toContain('SALES-S');
    expect(names).not.toContain('CASH-S');
  });

  it('shows a loss as a negative profit', async () => {
    const q = (
      await get(
        '/accounting/reports/profit-loss?from=2026-05-01&to=2026-05-10',
      ).expect(200)
    ).body;
    expect(q.profitMinor).toBe('-30000');
  });

  it('balance sheet balances with profit to date in equity, as of any date', async () => {
    const bs = (await get('/accounting/reports/balance-sheet').expect(200))
      .body;
    expect(bs.assets.totalMinor).toBe('610000');
    expect(bs.equity.totalMinor).toBe('500000');
    expect(bs.profitToDateMinor).toBe('110000');
    expect(bs.equityTotalMinor).toBe('610000');
    expect(bs.liabilitiesAndEquityMinor).toBe('610000');
    expect(bs.balanced).toBe(true);
    const april = (
      await get('/accounting/reports/balance-sheet?asOf=2026-04-30').expect(200)
    ).body;
    expect(april.assets.totalMinor).toBe('600000');
    expect(april.profitToDateMinor).toBe('100000');
    expect(april.balanced).toBe(true);
    const empty = (
      await get('/accounting/reports/balance-sheet?asOf=2026-03-31').expect(200)
    ).body;
    expect(empty).toMatchObject({
      assets: { totalMinor: '0' },
      balanced: true,
    });
  });

  it('rejects bad dates, lets a member read, and is read-only', async () => {
    await get(
      '/accounting/reports/profit-loss?from=2026-06-01&to=2026-05-01',
    ).expect(400);
    await get('/accounting/reports/profit-loss?from=nope').expect(400);
    await get('/accounting/reports/balance-sheet?asOf=2026-13-01').expect(400);
    await as(memberToken)(
      api().get('/api/v1/accounting/reports/balance-sheet'),
    ).expect(200);
    await as(memberToken)(
      api().get('/api/v1/accounting/reports/profit-loss'),
    ).expect(200);
    await post('/accounting/reports/balance-sheet').expect(404);
  });
});
