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

describe('Accounting statements by section and trial balance options (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let jv: string;
  const ids: Record<string, string> = {};
  const groups: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    api()
      .post(`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const voucher = (date: string, dr: string, cr: string, minor: string) =>
    post('/accounting/vouchers', {
      voucherTypeId: jv,
      voucherDate: date,
      currency: 'INR',
      idempotencyKey: `k-${randomUUID()}`,
      lines: [
        { ledgerId: dr, side: 'debit', minor },
        { ledgerId: cr, side: 'credit', minor },
      ],
    }).expect(201);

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
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
    jv = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    type Node = { id: string; name: string; nature: string; children?: Node[] };
    const walk = (list: Node[]) =>
      list.forEach((g) => {
        groups[g.name] = g.id;
        walk(g.children ?? []);
      });
    walk((await get('/accounting/chart/tree').expect(200)).body);
    for (const [code, nature, group] of [
      ['SALES', 'income', 'Sales'],
      ['INTEREST', 'income', 'Indirect and Other Income'],
      ['BUY', 'expense', 'Purchases'],
      ['RENT', 'expense', 'Operating Expenses'],
      ['LOANFEE', 'expense', 'Finance Costs'],
      ['ITAX', 'expense', 'Income Tax Expense'],
      ['TILL', 'asset', 'Cash'],
    ])
      ids[code] = (
        await post('/accounting/ledgers', {
          code,
          name: code,
          nature,
          groupId: groups[group],
        }).expect(201)
      ).body.id;
    // Last year April, then this year April and May.
    await voucher('2025-04-10', ids.TILL, ids.SALES, '500');
    await voucher('2026-04-10', ids.TILL, ids.SALES, '1000');
    await voucher('2026-05-10', ids.TILL, ids.SALES, '2000');
    await voucher('2026-04-15', ids.BUY, ids.TILL, '300');
    await voucher('2026-04-20', ids.RENT, ids.TILL, '100');
    await voucher('2026-05-20', ids.TILL, ids.INTEREST, '50');
    await voucher('2026-05-21', ids.LOANFEE, ids.TILL, '20');
    await voucher('2026-05-22', ids.ITAX, ids.TILL, '30');
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const RANGE = 'from=2026-04-01&to=2026-05-31';
  type Section = {
    key: string;
    totalsMinor: string[];
    lines: { code: string }[];
  };
  const sectioned = async (query = RANGE) =>
    (await get(`/accounting/reports/profit-loss/sections?${query}`).expect(200))
      .body;
  const section = (r: { sections: Section[] }, key: string) =>
    r.sections.find((s) => s.key === key)!;

  it('steps from revenue to the same net profit as the group report', async () => {
    const r = await sectioned();
    const plain = (
      await get(`/accounting/reports/profit-loss?${RANGE}`).expect(200)
    ).body;
    expect(r.netProfitMinor).toEqual([plain.profitMinor]);
    expect(r.grossProfitMinor).toEqual(['2700']);
    expect(r.operatingProfitMinor).toEqual(['2600']);
    expect(r.profitBeforeTaxMinor).toEqual(['2630']);
    expect(r.netProfitMinor).toEqual(['2600']);
    expect(section(r, 'other_income').lines.map((l) => l.code)).toEqual([
      'INTEREST',
    ]);
  });

  it('shows a column a month and the year before, adding up to the whole', async () => {
    const r = await sectioned(`${RANGE}&interval=month&compare=previous-year`);
    expect(r.columns.map((c: { from: string }) => c.from)).toEqual([
      '2026-04-01',
      '2026-05-01',
      '2025-04-01',
      '2025-05-01',
    ]);
    expect(r.netProfitMinor).toEqual(['600', '2000', '500', '0']);
    await get('/accounting/reports/profit-loss/sections?interval=month').expect(
      400,
    );
    await get(
      '/accounting/reports/profit-loss/sections?from=2000-01-01&to=2026-05-31&interval=month',
    ).expect(400);
  });

  it('moves a group between sections without changing the profit', async () => {
    const patch = (id: string, body: object) =>
      api()
        .patch(`/api/v1/accounting/groups/${id}`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
    await patch(groups['Operating Expenses'], {
      statementSection: 'revenue',
    }).expect(400);
    await patch(groups['Operating Expenses'], {
      statementSection: 'cost_of_sales',
    }).expect(200);
    const r = await sectioned();
    expect(r.grossProfitMinor).toEqual(['2600']);
    expect(r.netProfitMinor).toEqual(['2600']);
    await patch(groups['Operating Expenses'], {
      statementSection: 'operating_expense',
    }).expect(200);
  });

  it('follows a new group order in the statements and keeps every total', async () => {
    const names = async () =>
      (await sectioned()).sections[0].lines.map(
        (l: { code: string }) => l.code,
      );
    const list = (await get('/accounting/groups?limit=200').expect(200)).body
      .rows as {
      id: string;
      parentId: string | null;
    }[];
    const extra = (
      await post('/accounting/ledgers', {
        code: 'SERVICE',
        name: 'SERVICE',
        nature: 'income',
        groupId: groups['Other Operating Income'],
      }).expect(201)
    ).body.id;
    await voucher('2026-04-11', ids.TILL, extra, '10');
    const before = await sectioned();
    expect(await names()).toEqual(['SERVICE', 'SALES']);
    const siblings = list
      .filter((g) => g.parentId === groups['Revenue'])
      .map((g) => g.id);
    const sales = groups['Sales'];
    await api()
      .put('/api/v1/accounting/groups/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ ids: [sales, ...siblings.filter((id) => id !== sales)] })
      .expect(200);
    expect(await names()).toEqual(['SALES', 'SERVICE']);
    expect((await sectioned()).netProfitMinor).toEqual(before.netProfitMinor);
  });

  it('keeps the trial balance equal with group subtotals, last year and empty ledgers', async () => {
    const tb = async (query: string) =>
      (
        await get(`/accounting/reports/trial-balance?${RANGE}${query}`).expect(
          200,
        )
      ).body;
    const plain = await tb('');
    const sum = (rows: Record<string, string>[], key: string) =>
      rows.reduce((total, r) => total + BigInt(r[key]), 0n).toString();
    for (const key of [
      'openingDebitMinor',
      'debitMinor',
      'creditMinor',
      'closingDebitMinor',
    ])
      expect(sum(plain.groups, key)).toBe(plain.totals[key]);
    const compared = await tb('&compare=previous-year');
    expect(compared.totals.previousDebitMinor).toBe(
      compared.totals.previousCreditMinor,
    );
    expect(compared.totals.previousDebitMinor).toBe('500');
    expect(sum(compared.groups, 'previousDebitMinor')).toBe('500');
    const all = await tb('&includeZero=true');
    expect(all.rows.length).toBeGreaterThan(plain.rows.length);
    expect(all.totals).toEqual(plain.totals);
    expect(plain.mayNotBalance).toBe(false);
  });

  it('says a cost centre view may not balance', async () => {
    const centre = (
      await post('/accounting/cost-centres', {
        code: 'OPS',
        name: 'Ops',
      }).expect(201)
    ).body.id;
    const r = (
      await get(
        `/accounting/reports/trial-balance?costCentreId=${centre}`,
      ).expect(200)
    ).body;
    expect(r).toMatchObject({ mayNotBalance: true, rows: [] });
  });

  it('exports the sectioned statement', async () => {
    await post('/accounting/csv/export', {
      resource: 'profit-loss-sections',
      query: { from: '2026-04-01', to: '2026-05-31', interval: 'month' },
    }).expect(201);
  });
});
