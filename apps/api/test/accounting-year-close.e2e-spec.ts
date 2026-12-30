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

describe('Year-end close (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let checker: string;
  let typeId: string;
  let cash: string;
  let sales: string;
  let rent: string;
  let capital: string;
  const api = () => request(app.getHttpServer());
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const get = (url: string, t = owner) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${t}`);
  const post = (url: string, body: object = {}, t = owner) =>
    api().post(`/api/v1${url}`).set('Authorization', `Bearer ${t}`).send(body);
  const put = (url: string, body: object, t = owner) =>
    api().put(`/api/v1${url}`).set('Authorization', `Bearer ${t}`).send(body);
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
    post('/accounting/vouchers', {
      voucherTypeId: typeId,
      voucherDate: date,
      currency: 'INR',
      idempotencyKey: randomUUID(),
      lines: lines.map(([ledgerId, side, minor]) => ({
        ledgerId,
        side,
        minor,
      })),
    });
  const pl = async (q = '') =>
    (await get(`/accounting/reports/profit-loss${q}`).expect(200)).body;
  const bs = async (asOf: string) =>
    (await get(`/accounting/reports/balance-sheet?asOf=${asOf}`).expect(200))
      .body;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `checker-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'admin',
      password: 'E2eUserPassw0rd!',
    }).expect(201);
    checker = await login(email, 'E2eUserPassw0rd!');
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    typeId = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    cash = await ledger('CASH-Y', 'asset', 'Cash');
    sales = await ledger('SALES-Y', 'income', 'Sales');
    rent = await ledger('RENT-Y', 'expense', 'Cost of Sales');
    capital = await ledger('CAP-Y', 'equity', 'Capital and Equity');
    await jv('2025-04-01', [
      [cash, 'debit', '500000'],
      [capital, 'credit', '500000'],
    ]).expect(201);
    await jv('2025-06-10', [
      [cash, 'debit', '100000'],
      [sales, 'credit', '100000'],
    ]).expect(201);
    await jv('2025-07-05', [
      [rent, 'debit', '30000'],
      [cash, 'credit', '30000'],
    ]).expect(201);
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('starts the fiscal year in the month the books choose', async () => {
    const startMonth = async () =>
      (await get('/accounting/year-close').expect(200)).body.startMonth;
    // Books kept in rupees begin with April.
    expect(await startMonth()).toBe(4);
    const choose = (month: number) =>
      put('/accounting/year-close/start-month', { startMonth: month }).expect(
        200,
      );
    await choose(1);
    expect(await startMonth()).toBe(1);
    await choose(4);
  });

  it('refuses a date that is not a year end, or a year that has not ended', async () => {
    await post('/accounting/year-close', { yearEnd: '2026-03-30' }).expect(400);
    await post('/accounting/year-close', { yearEnd: '2027-03-31' }).expect(400);
  });

  it('previews the result a close would carry to retained earnings', async () => {
    const p = (
      await get('/accounting/year-close/preview?yearEnd=2026-03-31').expect(200)
    ).body;
    expect(p.profitMinor).toBe('70000');
    expect(p.warnings).toEqual({
      unreconciledLines: 0,
      openingDifferenceMinor: '0',
    });
    const years = (await get('/accounting/year-close/years').expect(200)).body;
    expect(years.at(-1)).toMatchObject({ status: 'open' });
  });

  it('needs a second person to approve', async () => {
    const id = (
      await post('/accounting/year-close', { yearEnd: '2026-03-31' }).expect(
        201,
      )
    ).body.id;
    await post(`/accounting/year-close/${id}/approve`).expect(403);
    await post('/accounting/year-close', { yearEnd: '2026-03-31' }).expect(409);
    await post(`/accounting/year-close/${id}/cancel`).expect(200);
    await post(`/accounting/year-close/${id}/approve`, {}, checker).expect(409);
  });

  it('waits for drafts dated in the year', async () => {
    const types = (await get('/accounting/voucher-types?limit=50')).body.rows;
    const draft = (
      await post('/accounting/voucher-drafts', {
        voucherTypeId: types.find((t: { kind: string }) => t.kind === 'journal')
          .id,
        voucherDate: '2026-03-01',
        currency: 'INR',
        lines: [
          { ledgerId: rent, side: 'debit', minor: '1' },
          { ledgerId: cash, side: 'credit', minor: '1' },
        ],
      }).expect(201)
    ).body;
    const preview = await get(
      '/accounting/year-close/preview?yearEnd=2026-03-31',
    ).expect(200);
    expect(preview.body.blockers.drafts).toBe(1);
    await post('/accounting/year-close', { yearEnd: '2026-03-31' }).expect(409);
    await post(`/accounting/voucher-drafts/${draft.id}/cancel`).expect(200);
  });

  let closeId: string;
  it('posts the closing journal, locks the year and keeps the balance sheet balanced', async () => {
    const r = await post('/accounting/year-close', { yearEnd: '2026-03-31' });
    expect(r.status).toBe(201);
    closeId = r.body.id;
    // The usual order of work: March is locked before the year is closed.
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-03-31',
      reason: 'March is final',
    }).expect(200);
    const done = (
      await post(
        `/accounting/year-close/${closeId}/approve`,
        {},
        checker,
      ).expect(200)
    ).body;
    expect(done.status).toBe('closed');
    // The closed year still shows its income and expense.
    const year = await pl('?from=2025-04-01&to=2026-03-31');
    expect(year.income.totalMinor).toBe('100000');
    expect(year.profitMinor).toBe('70000');
    // Retained earnings now hold the profit; profit to date starts again from nil.
    const sheet = await bs('2026-03-31');
    expect(sheet.balanced).toBe(true);
    expect(sheet.profitToDateMinor).toBe('0');
    expect(sheet.equityTotalMinor).toBe('570000');
    // The books are locked through the year end.
    const locked = await jv('2026-03-31', [
      [cash, 'debit', '1'],
      [capital, 'credit', '1'],
    ]);
    expect(locked.status).toBe(409);
  });

  it('leaves the closing journal out of the cash flow', async () => {
    const flow = (
      await get(
        '/accounting/reports/cash-flow?from=2025-04-01&to=2026-03-31',
      ).expect(200)
    ).body;
    // With the closing journal counted, profit would read as nil and reappear under financing.
    expect(flow.profitMinor).toBe('70000');
    expect(flow.balanced).toBe(true);
  });

  it('does not let the closing journal be reversed like any voucher', async () => {
    const closing = (
      await get('/accounting/vouchers?limit=100').expect(200)
    ).body.rows.find(
      (v: { sourceType: string }) => v.sourceType === 'year_close',
    );
    const res = await post(`/accounting/vouchers/${closing.id}/reverse`, {
      voucherDate: '2026-04-15',
      idempotencyKey: randomUUID(),
    }).expect(409);
    expect(res.body.message).toMatch(/reopen the year/);
  });

  it('refuses to close the same year again', async () => {
    await post('/accounting/year-close', { yearEnd: '2026-03-31' }).expect(409);
  });

  it('reopens with a reason, reversing the closing journal and lifting the lock', async () => {
    await post(`/accounting/year-close/${closeId}/reopen`, {
      reason: '',
    }).expect(400);
    const row = (
      await post(
        `/accounting/year-close/${closeId}/reopen`,
        { reason: 'late bill found' },
        checker,
      ).expect(200)
    ).body;
    expect(row.status).toBe('reopened');
    expect(row.reopenReason).toBe('late bill found');
    expect((await bs('2026-03-31')).profitToDateMinor).toBe('70000');
    expect((await pl('?from=2025-04-01&to=2026-03-31')).profitMinor).toBe(
      '70000',
    );
    await jv('2026-03-31', [
      [cash, 'debit', '1'],
      [capital, 'credit', '1'],
    ]).expect(201);
  });
});
