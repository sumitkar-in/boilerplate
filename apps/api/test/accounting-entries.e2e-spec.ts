import { ReportSchedulesService } from '../src/modules/accounting/report-schedules.service';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { NotificationsService } from '../src/modules/notifications';
import { BudgetAlertsService } from '../src/modules/accounting/budget-alerts.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { RecurringService } from '../src/modules/accounting/recurring.service';
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import { drainEvents } from './utils/drain-events';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting expense and income entries (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());
  const as = (r: request.Test, t = tenant, bearer = token) =>
    r.set('x-tenant-id', t.slug).set('Authorization', `Bearer ${bearer}`);
  const get = (url: string) => as(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    as(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    as(api().put(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
  const login = async (t: TestTenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
  const ledger = async (code: string, nature: string, group: string) => {
    const groups = await get(
      `/accounting/groups?search=${encodeURIComponent(group)}`,
    ).expect(200);
    return (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: groups.body.rows.find(
          (g: { name: string }) => g.name === group,
        ).id,
      }).expect(201)
    ).body.id as string;
  };
  const expense = (over: object = {}) => ({
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    paidFromLedgerId: ids.cash,
    items: [{ ledgerId: ids.rent, amountMinor: '500' }],
    ...over,
  });
  const balance = async (id: string) =>
    (
      await get(
        `/accounting/reports/ledger?ledgerId=${id}&from=2026-04-01&to=2027-03-31`,
      ).expect(200)
    ).body.closing.minor as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['accounting', 'notifications'],
    });
    other = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    ids.cash = await ledger('TILL', 'asset', 'Cash');
    ids.rent = await ledger('RENT', 'expense', 'Operating Expenses');
    ids.other = await ledger('OTH', 'income', 'Sales');
    ids.vendor = (
      await post('/accounting/parties', {
        code: 'V-1',
        name: 'Landlord',
        kind: 'vendor',
      }).expect(201)
    ).body.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('leaves balances alone until the entry is posted, once', async () => {
    const body = expense();
    const draft = (await post('/accounting/expense-entries', body).expect(201))
      .body;
    expect(draft.status).toBe('draft');
    expect(
      (await post('/accounting/expense-entries', body).expect(201)).body.id,
    ).toBe(draft.id);
    expect(await balance(ids.rent)).toBe('0');
    await put(
      `/accounting/expense-entries/${draft.id}`,
      expense({ items: [{ ledgerId: ids.rent, amountMinor: '700' }] }),
    ).expect(200);
    const url = `/accounting/voucher-drafts/${draft.id}/post`;
    await post(url).expect(200);
    await post(url).expect(200);
    expect(await balance(ids.rent)).toBe('700');
    const list = await get('/accounting/expense-entries').expect(200);
    expect(list.body.rows[0]).toMatchObject({
      status: 'posted',
      totalMinor: '700',
      outstandingMinor: null,
    });
    expect(list.body.rows[0].number).toBeTruthy();
  });

  it('shows what is unpaid on credit, and books income', async () => {
    const credit = (
      await post(
        '/accounting/expense-entries',
        expense({
          paidFromLedgerId: undefined,
          partyId: ids.vendor,
          billNo: 'LL-1',
        }),
      ).expect(201)
    ).body;
    await post(`/accounting/voucher-drafts/${credit.id}/post`).expect(200);
    const listed = await get('/accounting/expense-entries').expect(200);
    expect(listed.body.rows[0]).toMatchObject({
      party: 'Landlord',
      outstandingMinor: '500',
    });
    const income = (
      await post('/accounting/income-entries', {
        date: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        receivedIntoLedgerId: ids.cash,
        items: [{ ledgerId: ids.other, amountMinor: '900' }],
      }).expect(201)
    ).body;
    await post(`/accounting/voucher-drafts/${income.id}/post`).expect(200);
    expect(await balance(ids.other)).toBe('900');
    await post('/accounting/expense-entries', {
      ...expense(),
      partyId: ids.vendor,
    }).expect(400);
  });

  it('repeats a draft once per date, posting where allowed', async () => {
    const draft = (
      await post(
        '/accounting/expense-entries',
        expense({ items: [{ ledgerId: ids.rent, amountMinor: '10' }] }),
      ).expect(201)
    ).body;
    const template = (
      await post('/accounting/recurring', {
        draftId: draft.id,
        name: 'Rent',
        frequency: 'monthly',
        startDate: '2026-04-30',
        endDate: '2026-06-30',
        autoPost: true,
      }).expect(201)
    ).body;
    const before = BigInt(await balance(ids.rent));
    const context = {
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
      userId: tenant.tenantId,
    } as TenantContext;
    const sweep = () => app.get(RecurringService).sweep(context, '2026-12-01');
    expect(await sweep()).toBe(3);
    expect(await sweep()).toBe(0);
    expect(BigInt(await balance(ids.rent))).toBe(before + 30n);
    const runs = (
      await get(`/accounting/recurring/${template.id}/runs`).expect(200)
    ).body;
    expect(runs.map((r: { dueDate: string }) => r.dueDate)).toEqual([
      '2026-06-30',
      '2026-05-30',
      '2026-04-30',
    ]);
    const changed = await as(
      api().patch(`/api/v1/accounting/recurring/${template.id}`),
    )
      .send({ name: 'Rent monthly', endDate: null })
      .expect(200);
    expect(changed.body).toMatchObject({
      name: 'Rent monthly',
      endDate: null,
    });
    const found = async (q: string) =>
      (await get(`/accounting/expense-entries?${q}`).expect(200)).body.total;
    expect(await found('search=no-such-text%25')).toBe(0);
    expect(await found('to=1999-01-01')).toBe(0);
    expect(await found('from=1999-01-01')).toBeGreaterThan(0);
    const supplier = (
      await post('/accounting/parties', {
        code: 'SRCH1',
        name: 'Zebra Traders',
        kind: 'vendor',
      }).expect(201)
    ).body;
    await post('/accounting/expense-entries', {
      ...expense({ paidFromLedgerId: undefined, partyId: supplier.id }),
      billNo: 'QX-778',
      narration: 'Quarterly pest control',
    }).expect(201);
    for (const q of ['pest control', 'QX-778', 'zebra'])
      expect(await found(`search=${encodeURIComponent(q)}`)).toBe(1);
    // A mail that fails and an entry that fails do not stop the next one.
    const spare = (
      await post('/accounting/ledgers', {
        code: 'SPARE',
        name: 'Spare',
        nature: 'expense',
        groupId: (await get(`/accounting/ledgers/${ids.rent}`).expect(200)).body
          .groupId,
      }).expect(201)
    ).body;
    const every = async (name: string, ledgerId: string) => {
      const from = (
        await post(
          '/accounting/expense-entries',
          expense({ items: [{ ledgerId, amountMinor: '10' }] }),
        ).expect(201)
      ).body;
      await post('/accounting/recurring', {
        draftId: from.id,
        name,
        frequency: 'monthly',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        autoPost: true,
      }).expect(201);
    };
    await every('Broken', spare.id);
    await every('Fine', ids.rent);
    await as(api().patch(`/api/v1/accounting/ledgers/${spare.id}`))
      .send({ isActive: false })
      .expect(200);
    const mail = app.get(NotificationsService);
    const send = mail.sendEmail.bind(mail);
    mail.sendEmail = () => Promise.reject(new Error('mail is down'));
    try {
      expect(await sweep()).toBe(1);
    } finally {
      mail.sendEmail = send;
    }
    const theirs = await login(other);
    const list = await as(
      api().get('/api/v1/accounting/recurring'),
      other,
      theirs,
    ).expect(200);
    expect(list.body.total).toBe(0);
  });

  it('adds posted expenses up by account', async () => {
    const { rows } = (
      await get('/accounting/expense-entries/report').expect(200)
    ).body;
    const posted = (
      await get('/accounting/expense-entries?status=posted&limit=100').expect(
        200,
      )
    ).body.total;
    expect(rows.length > 0).toBe(posted > 0);
    for (const r of rows) expect(BigInt(r.totalMinor)).toBeGreaterThan(0n);
    await get('/accounting/expense-entries/report?from=2030-01-01').expect(
      200,
      {
        rows: [],
      },
    );
  });

  it('keeps a petty cash box within its float and books a shortfall', async () => {
    const till = await ledger('PETTY', 'asset', 'Cash');
    const short = await ledger('SHORT', 'expense', 'Operating Expenses');
    await put('/accounting/settings/defaults', {
      cashDifferenceLedgerId: short,
    }).expect(200);
    const box = (
      await post('/accounting/petty-cash', {
        name: 'Front desk',
        ledgerId: till,
        floatMinor: '1000',
      }).expect(201)
    ).body;
    const url = `/accounting/petty-cash/${box.id}`;
    // Only a member may hold a box.
    await as(api().patch(`/api/v1${url}`))
      .send({ custodianUserId: randomUUID() })
      .expect(400);
    const top = {
      date: '2026-06-05',
      fromLedgerId: ids.cash,
      idempotencyKey: key(),
    };
    await post(`${url}/replenish`, top).expect(200);
    await post(`${url}/replenish`, top).expect(200);
    expect(await balance(till)).toBe('1000');
    await post(`${url}/replenish`, {
      ...top,
      amountMinor: '1',
      idempotencyKey: key(),
    }).expect(409);
    const count = {
      date: '2026-06-06',
      countedMinor: '900',
      idempotencyKey: key(),
    };
    await post(`${url}/count`, count).expect(200);
    await post(`${url}/count`, count).expect(200);
    expect(await balance(till)).toBe('900');
    expect(await balance(short)).toBe('100');
    const listed = await get('/accounting/petty-cash').expect(200);
    expect(listed.body.rows[0].balanceMinor).toBe('900');
    const theirs = await login(other);
    const list = await as(
      api().get('/api/v1/accounting/petty-cash'),
      other,
      theirs,
    ).expect(200);
    expect(list.body.total).toBe(0);
  });

  it('measures a budget against the ledger and splits exactly', async () => {
    const made = (
      await post('/accounting/budgets', {
        name: 'Rent',
        fiscalYearStart: '2026-04-01',
        alertPercent: 50,
        lines: [
          {
            ledgerId: ids.rent,
            periodStart: '2026-04-01',
            periodEnd: '2027-03-31',
            amountMinor: '1000',
          },
        ],
      }).expect(201)
    ).body;
    const url = `/accounting/budgets/${made.id}`;
    await post(`${url}/submit`).expect(200);
    await post(`${url}/approve`).expect(403);
    const report = (await get(`${url}/variance`).expect(200)).body.rows[0];
    expect(report.actualMinor).toBe(await balance(ids.rent));
    expect(report.overspent).toBe(true);
    const second = { ...tenant, ownerEmail: `budget-${tenant.slug}@e2e.test` };
    await post('/auth/users', {
      email: second.ownerEmail,
      role: 'admin',
      password: second.ownerPassword,
    }).expect(201);
    await as(
      api().post(`/api/v1${url}/approve`),
      second,
      await login(second),
    ).expect(200);
    const alerts = () =>
      app.get(BudgetAlertsService).run({
        tenantId: tenant.tenantId,
        schemaName: tenant.schemaName,
        enabledFeatures: new Set(['accounting', 'notifications']),
      } as unknown as TenantContext);
    expect(await alerts()).toBe(1);
    expect(await alerts()).toBe(0);
    await put('/accounting/report-schedules', {
      resource: 'trial-balance',
      frequency: 'monthly',
      format: 'csv',
    }).expect(200);
    const mail = () =>
      app.get(ReportSchedulesService).run(
        {
          tenantId: tenant.tenantId,
          schemaName: tenant.schemaName,
          enabledFeatures: new Set(['accounting', 'notifications']),
        } as unknown as TenantContext,
        '2026-07-02',
      );
    expect(await mail()).toBe(1);
    expect(await mail()).toBe(0);

    const centre = async (code: string) =>
      (await post('/accounting/cost-centres', { code, name: code }).expect(201))
        .body.id as string;
    const shares = [
      { costCentreId: await centre('A'), bp: 3333 },
      { costCentreId: await centre('B'), bp: 6667 },
    ];
    const template = (
      await post('/accounting/cost-templates', {
        name: 'Thirds',
        shares,
      }).expect(201)
    ).body;
    const parts = (
      await post(`/accounting/cost-templates/${template.id}/split`, {
        amountMinor: '100',
      }).expect(200)
    ).body;
    expect(parts.map((p: { minor: string }) => p.minor)).toEqual(['33', '67']);
    const theirs = await login(other);
    const list = await as(
      api().get('/api/v1/accounting/budgets'),
      other,
      theirs,
    ).expect(200);
    expect(list.body.total).toBe(0);
  });

  it('waits for approval where asked, and the direct route refuses', async () => {
    await put('/accounting/settings/draft-approval', {
      kinds: ['expense'],
    }).expect(200);
    await post('/accounting/expenses', expense()).expect(409);
    const draft = (
      await post('/accounting/expense-entries', expense()).expect(201)
    ).body;
    expect(draft.status).toBe('submitted');
    await post(`/accounting/voucher-drafts/${draft.id}/post`).expect(409);
  });

  it('posts an approved taxed entry once, through the event relay', async () => {
    const email = `checker-${tenant.slug}@e2e.test`;
    const password = 'E2ePassw0rd!Aa1';
    await post('/auth/users', { email, role: 'admin', password }).expect(201);
    const checker = await login({
      ...tenant,
      ownerEmail: email,
      ownerPassword: password,
    });
    await post('/accounting/tax/presets/install').expect(201);
    await put('/accounting/tax/settings', { jurisdictionCode: 'KA' }).expect(
      200,
    );
    const code = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body.rows.find((c: { code: string }) => c.code === 'TAX-18').id;
    await put('/accounting/settings/draft-approval', {
      kinds: ['expense', 'income'],
    }).expect(200);
    const taxed = (ledgerId: string) => [
      { ledgerId, amountMinor: '10000', taxCodeId: code },
    ];
    const drafts = [
      (
        await post(
          '/accounting/expense-entries',
          expense({
            items: taxed(ids.rent),
            counterpartyJurisdiction: 'KA',
          }),
        ).expect(201)
      ).body,
      (
        await post('/accounting/income-entries', {
          date: '2026-06-02',
          currency: 'INR',
          idempotencyKey: key(),
          receivedIntoLedgerId: ids.cash,
          counterpartyJurisdiction: 'KA',
          items: taxed(ids.other),
        }).expect(201)
      ).body,
    ];
    for (const draft of drafts) {
      expect(draft.status).toBe('submitted');
      const waiting = (
        await get(`/accounting/voucher-drafts/${draft.id}`).expect(200)
      ).body;
      await as(
        api().post(
          `/api/v1/approvals/requests/${waiting.approvalRequestId}/approve`,
        ),
        tenant,
        checker,
      )
        .send({ note: 'checked' })
        .expect(200);
    }
    // The first decision is given up before delivery, retried, and still posts exactly once.
    const events = (query: ReturnType<typeof sql>) =>
      app
        .get(TenantDbService)
        .withTenantDb(
          { id: tenant.tenantId, schemaName: tenant.schemaName },
          (db) => db.execute(query),
        );
    const [dead] = (
      await events(
        sql`UPDATE event_outbox SET status = 'dead', attempts = 8, last_error = 'x'
            WHERE id = (SELECT id FROM event_outbox WHERE event_type LIKE 'approval%' AND status = 'pending' ORDER BY created_at LIMIT 1)
            RETURNING id`,
      )
    ).rows as Array<{ id: string }>;
    await post(`/accounting/integration/events/${dead.id}/retry`).expect(200);
    await drainEvents(app, tenant);
    await drainEvents(app, tenant);
    await events(
      sql`UPDATE event_outbox SET status = 'dead', last_error = 'x' WHERE id = ${dead.id}`,
    );
    // Its handler has run, so there is nothing of ours left to retry.
    await post(`/accounting/integration/events/${dead.id}/retry`).expect(409);
    await drainEvents(app, tenant);
    for (const draft of drafts) {
      const after = (
        await get(`/accounting/voucher-drafts/${draft.id}`).expect(200)
      ).body;
      expect([after.status, after.failureReason]).toEqual(['posted', null]);
    }
  });

  it('sends a repeated entry for approval where approval is on', async () => {
    const draft = (
      await post('/accounting/expense-entries', expense()).expect(201)
    ).body;
    const template = (
      await post('/accounting/recurring', {
        draftId: draft.id,
        name: 'Approved rent',
        frequency: 'yearly',
        startDate: '2026-05-01',
        autoPost: true,
      }).expect(201)
    ).body;
    const context = {
      tenantId: tenant.tenantId,
      schemaName: tenant.schemaName,
      userId: tenant.tenantId,
    } as TenantContext;
    expect(
      await app.get(RecurringService).sweep(context, '2026-05-02'),
    ).toBeGreaterThan(0);
    const [run] = (
      await get(`/accounting/recurring/${template.id}/runs`).expect(200)
    ).body;
    const made = await get(`/accounting/voucher-drafts/${run.draftId}`);
    expect(made.body.status).toBe('submitted');
  });

  it('keeps one company’s entries out of another’s', async () => {
    const theirs = await login(other);
    const list = await as(
      api().get('/api/v1/accounting/expense-entries'),
      other,
      theirs,
    ).expect(200);
    expect(list.body.total).toBe(0);
  });
});
