import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import { drainEvents } from './utils/drain-events';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Payroll claims (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let own: string;
  let person: string;
  let category: string;
  let expense: string;
  let advances: string;
  let bank: string;
  const api = () => request(app.getHttpServer());
  const as = (
    t: string,
    method: 'get' | 'post' | 'put' | 'patch',
    url: string,
  ) => api()[method](`/api/v1${url}`).set('Authorization', `Bearer ${t}`);
  const get = (url: string) => as(token, 'get', url);
  const post = (url: string, body: object = {}) =>
    as(token, 'post', url).send(body);
  const put = (url: string, body: object) => as(token, 'put', url).send(body);
  const ledger = async (code: string, nature: string, group: string) => {
    const groups = (
      await get(
        `/accounting/groups?search=${encodeURIComponent(group)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: groups.find((g) => g.name === group)!.id,
      }).expect(201)
    ).body.id as string;
  };
  const balance = async (id: string) => {
    const rows = (await get('/accounting/reports/trial-balance').expect(200))
      .body.rows as Array<{
      ledgerId: string;
      closingDebitMinor: string;
      closingCreditMinor: string;
    }>;
    const r = rows.find((x) => x.ledgerId === id);
    return r ? BigInt(r.closingDebitMinor) - BigInt(r.closingCreditMinor) : 0n;
  };
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const claim = (fields: Record<string, string>, receipt = true) => {
    const r = as(own, 'post', '/payroll/me/claims');
    for (const [k, v] of Object.entries(fields)) void r.field(k, v);
    if (receipt)
      void r.attach('file', Buffer.from('%PDF-1.4 receipt'), {
        filename: 'bill.pdf',
        contentType: 'application/pdf',
      });
    return r;
  };
  const approve = async (subjectId: string) => {
    const waiting = (await get('/approvals/inbox').expect(200)).body
      .rows as Array<{ id: string; subjectId: string }>;
    await post(
      `/approvals/requests/${waiting.find((r) => r.subjectId === subjectId)!.id}/approve`,
    ).expect(200);
    await drainEvents(app, tenant);
  };
  const month = (ahead: number) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + ahead))
      .toISOString()
      .slice(0, 7);
  };
  const runMonth = async (m: string) => {
    const run = (await post('/payroll/runs', { month: m }).expect(201)).body;
    await post(`/payroll/runs/${run.id}/approve`, {
      idempotencyKey: `approve-${m}`,
    }).expect(201);
    return run.payslips[0].netMinor as string;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['payroll', 'people', 'employees', 'departments', 'accounting'],
    });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await post('/payroll/rules/install').expect(201);
    expense = await ledger('TRAVEL', 'expense', 'Operating Expenses');
    const salary = await ledger('SALEXP', 'expense', 'Operating Expenses');
    const net = await ledger('NETPAY', 'liability', 'Current Liabilities');
    advances = await ledger('EMPADV', 'asset', 'Current Assets');
    bank = await ledger('PAYBANK', 'liability', 'Current Liabilities');
    await put('/payroll/settings', {
      netPayableLedgerId: net,
      advanceLedgerId: advances,
      separateApprover: false,
    }).expect(200);
    const basic = (
      await post('/payroll/components', {
        code: 'BASIC',
        name: 'Basic',
        kind: 'earning',
        calc: 'fixed',
        tags: ['basic'],
        taxable: true,
        countsInGross: true,
        expenseLedgerId: salary,
      }).expect(201)
    ).body.id;
    const structureId = (
      await post('/payroll/structures', {
        code: 'STD',
        name: 'Standard',
        componentIds: [basic],
      }).expect(201)
    ).body.id;
    person = (
      await post('/employees', {
        name: 'Claimant',
        phone: '+919800000901',
        email: 'claimant@example.com',
      }).expect(201)
    ).body.id;
    await post('/people/profiles', {
      employeeId: person,
      joiningDate: '2026-01-01',
    }).expect(201);
    await post(`/people/profiles/${person}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: month(0),
    }).expect(201);
    await post(`/payroll/employees/${person}/assignments`, {
      structureId,
      effectiveFrom: '2026-01-01',
      currency: 'INR',
      values: [{ componentId: basic, amountMinor: '5000000' }],
    }).expect(201);
    const creds = {
      email: `claim-${tenant.slug}@e2e.test`,
      password: 'MemberPass123!',
    };
    await post('/auth/users', { ...creds, role: 'member' }).expect(201);
    own = await login(creds.email, creds.password);
    const userId = (
      JSON.parse(Buffer.from(own.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await put(`/people/profiles/${person}/user-link`, { userId }).expect(200);
    category = (
      await post('/payroll/claim-categories', {
        name: 'Travel',
        expenseLedgerId: expense,
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('pays a claim with the run, and recovers an advance only as far as the pay goes', async () => {
    const travel = {
      kind: 'reimbursement',
      amountMinor: '100000',
      reason: 'Taxi fares',
      categoryId: category,
    };
    await claim(travel, false).expect(400);
    const first = (await claim(travel).expect(201)).body.id;
    const advance = async (amountMinor: string, instalments: string) =>
      (
        await claim(
          { kind: 'advance', amountMinor, instalments, reason: 'Rent deposit' },
          false,
        ).expect(201)
      ).body.id as string;
    await claim(
      {
        kind: 'advance',
        amountMinor: '1000',
        instalments: '13',
        reason: 'xyz',
      },
      false,
    ).expect(400);
    const small = await advance('600000', '3');
    const big = await advance('9000000', '1');
    const pay = (id: string) =>
      post(`/payroll/claims/${id}/pay`, { ledgerId: bank });
    await pay(small).expect(409);
    await as(own, 'get', '/payroll/claims').expect(403);
    for (const id of [first, small, big]) await approve(id);
    await pay(first).expect(409);
    await pay(small).expect(200);
    await pay(small).expect(409);
    await pay(big).expect(200);
    await get(`/payroll/claims/${first}/receipt`).expect(200);

    // 50,000 pay + 1,000 back - 2,000 instalment; the 90,000 one does not fit and waits.
    expect(await runMonth(month(0))).toBe('4900000');
    expect(await balance(advances)).toBe(9_400_000n);
    expect(await balance(expense)).toBe(100_000n);

    // A correction of the month leaves instalments alone, though the big one is waiting.
    await post('/payroll/adjustments', {
      employeeId: person,
      kind: 'arrear',
      amountMinor: '100',
      currency: 'INR',
      reason: 'Small correction',
      month: month(0),
      expenseLedgerId: expense,
      payableLedgerId: expense,
    }).expect(201);
    const extra = (
      await post('/payroll/runs', {
        month: month(0),
        supplementary: true,
        employeeIds: [person],
      }).expect(201)
    ).body;
    expect(extra.payslips[0].netMinor).toBe('100');
    await post(`/payroll/runs/${extra.id}/approve`, {
      idempotencyKey: 'correction',
    }).expect(201);

    // Approved after this month was run, so it goes with the next one.
    const late = (await claim({ ...travel, amountMinor: '50000' }).expect(201))
      .body.id;
    await approve(late);
    expect(await runMonth(month(1))).toBe('4850000');
    const mine = (await as(own, 'get', '/payroll/me/claims').expect(200)).body;
    expect(mine.rows.map((r: { status: string }) => r.status).sort()).toEqual([
      'approved',
      'approved',
      'paid',
      'paid',
    ]);
  });

  it('works out a year of bonus from approved payslips and pays it once', async () => {
    const [y, m] = month(0).split('-').map(Number);
    const year = m >= 4 ? y : y - 1;
    // Basic is 50,000, above the eligibility ceiling: nothing is due.
    const none = (await get(`/payroll/bonus?year=${year}`).expect(200)).body;
    expect(none).toEqual([
      expect.objectContaining({ employeeName: 'Claimant', payableMinor: '0' }),
    ]);
    await post('/payroll/rules', {
      key: 'bonus',
      effectiveFrom: '2026-01-02',
      value: {
        eligibilityCeilingMinor: '10000000',
        calcCeilingMinor: '700000',
        rateBp: 833,
      },
    }).expect(201);
    const [due] = (await get(`/payroll/bonus?year=${year}`).expect(200)).body;
    // 8.33% of 7,000.00 for each month of this year that was run.
    expect(due.payableMinor).toBe(String(58310 * due.months));
    const pay = () =>
      post('/payroll/bonus', {
        year,
        month: month(2),
        expenseLedgerId: expense,
      }).expect(201);
    expect((await pay()).body.created).toBe(1);
    expect((await pay()).body.created).toBe(0);
    const [after] = (await get(`/payroll/bonus?year=${year}`).expect(200)).body;
    expect(after.payableMinor).toBe('0');
    const register = (
      await get(`/payroll/bonus/register?year=${year}`).expect(200)
    ).body;
    expect(register.dueOn).toBe(`${year + 1}-11-30`);
    expect(register.rows).toMatchObject([
      { employeeName: 'Claimant', approvedOn: null },
    ]);
    // More becomes due after it was added: the top-up is paid too.
    await post('/payroll/rules', {
      key: 'bonus',
      effectiveFrom: '2026-01-03',
      value: {
        eligibilityCeilingMinor: '10000000',
        calcCeilingMinor: '700000',
        rateBp: 2000,
      },
    }).expect(201);
    expect((await pay()).body.created).toBe(1);
  });

  it('takes every instalment left when the person leaves', async () => {
    const [y, m] = month(2).split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    await as(token, 'patch', `/people/profiles/${person}`)
      .send({ leavingDate: last })
      .expect(200);
    const run = (
      await post('/payroll/settlements', { employeeId: person }).expect((r) => {
        if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      })
    ).body;
    const owed = run.payslips[0].lines
      .filter((l: { componentCode: string }) => l.componentCode === 'RECOVERY')
      .reduce(
        (t: bigint, l: { amountMinor: string }) => t + BigInt(l.amountMinor),
        0n,
      );
    // The third part of the small advance, and the whole of the big one that never fitted.
    expect(owed).toBe(9_200_000n);
  });

  it('holds claims to the category limits and reports them', async () => {
    const meals = (
      await post('/payroll/claim-categories', {
        name: 'Meals',
        expenseLedgerId: expense,
        maxClaimMinor: '1000',
        monthlyLimitMinor: '1500',
        limitCurrency: 'INR',
      }).expect(201)
    ).body.id as string;
    await post('/payroll/claim-categories', {
      name: 'No currency',
      expenseLedgerId: expense,
      maxClaimMinor: '1',
    }).expect(400);
    const meal = (amountMinor: string) =>
      claim({
        kind: 'reimbursement',
        amountMinor,
        reason: 'Lunch',
        categoryId: meals,
      });
    const receipts = async () =>
      (await get(`/people/profiles/${person}/documents`).expect(200)).body
        .length as number;
    const held = await receipts();
    await meal('1001').expect(400);
    expect(await receipts()).toBe(held);
    const first = (await meal('1000').expect(201)).body.id as string;
    await meal('501').expect(400);
    await meal('500').expect(201);
    // A withdrawn claim frees its share of the month.
    await as(own, 'post', `/payroll/me/claims/${first}/withdraw`).expect(200);
    await meal('1000').expect(201);
    const report = (
      await get(
        `/payroll/claim-report?from=${month(-1)}&to=${month(1)}`,
      ).expect(200)
    ).body as Array<{ category: string; status: string; totalMinor: string }>;
    expect(report.filter((r) => r.category === 'Meals')).toMatchObject([
      { status: 'pending', claims: 2, totalMinor: '1500' },
      { status: 'withdrawn', claims: 1, totalMinor: '1000' },
    ]);
    await get('/payroll/claim-report?from=2026&to=2027').expect(400);
  });
});
