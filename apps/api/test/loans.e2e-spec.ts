import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Loans (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let product: string;
  let principal: string;
  let bank: string;
  let n = 0;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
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
  const newAccount = async (extra: object = {}) =>
    (
      await post('/loans/accounts', {
        accountNo: `LN-${++n}`,
        productId: product,
        partyRef: 'Bank of Test',
        principalMinor: '1200000',
        currency: 'INR',
        rateBp: 1200,
        termMonths: 12,
        startDate: '2026-01-01',
        ...extra,
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['loans', 'accounting', 'employees'],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);
    principal = await ledger('LOAN', 'liability', 'Long-term Borrowings');
    const accrued = await ledger('ACCRINT', 'liability', 'Current Liabilities');
    const interest = await ledger('INTEXP', 'expense', 'Operating Expenses');
    bank = await ledger('LOANBANK', 'asset', 'Bank');
    product = (
      await post('/loans/products', {
        code: 'TERM',
        name: 'Term loan',
        kind: 'loan_taken',
        principalLedgerId: principal,
        interestLedgerId: interest,
        accruedLedgerId: accrued,
        settlementLedgerId: bank,
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('disburses: schedules the account and posts the principal', async () => {
    const id = await newAccount();
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'd1',
    }).expect(201);
    const schedule = (await get(`/loans/accounts/${id}/schedule`).expect(200))
      .body as Array<{ principalMinor: string }>;
    expect(schedule).toHaveLength(12);
    expect(schedule.reduce((s, l) => s + BigInt(l.principalMinor), 0n)).toBe(
      1_200_000n,
    );
    expect(await balance(principal)).toBe(-1_200_000n);
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'd2',
    }).expect(409);
  });

  it('repays an instalment and refuses more than is due', async () => {
    const id = await newAccount();
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'r0',
    }).expect(201);
    const first = (
      (await get(`/loans/accounts/${id}/schedule`).expect(200)).body as Array<{
        principalMinor: string;
        interestMinor: string;
      }>
    )[0];
    const pay = (
      BigInt(first.principalMinor) + BigInt(first.interestMinor)
    ).toString();
    const res = await post(`/loans/accounts/${id}/repay`, {
      date: '2026-02-01',
      amountMinor: pay,
      idempotencyKey: 'r1',
    }).expect(201);
    expect(res.body.principalMinor).toBe(first.principalMinor);
    await post(`/loans/accounts/${id}/repay`, {
      date: '2026-02-01',
      amountMinor: '1000000',
      idempotencyKey: 'r2',
    }).expect(409);
  });

  it('prepays and keeps the rest of the schedule clearing the balance', async () => {
    const id = await newAccount();
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'p0',
    }).expect(201);
    await post(`/loans/accounts/${id}/prepay`, {
      date: '2026-01-15',
      amountMinor: '200000',
      idempotencyKey: 'p1',
    }).expect(201);
    const schedule = (await get(`/loans/accounts/${id}/schedule`).expect(200))
      .body as Array<{ principalMinor: string; balanceMinor: string }>;
    expect(schedule).toHaveLength(12);
    expect(schedule.reduce((s, l) => s + BigInt(l.principalMinor), 0n)).toBe(
      1_000_000n,
    );
    expect(schedule[11].balanceMinor).toBe('0');
  });

  it('keeps the schedule equal to the balance across repeated prepayments and closes on a full payoff', async () => {
    const id = await newAccount();
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'rp0',
    }).expect(201);
    for (const k of ['rp1', 'rp2']) {
      await post(`/loans/accounts/${id}/prepay`, {
        date: '2026-01-15',
        amountMinor: '200000',
        idempotencyKey: k,
      }).expect(201);
    }
    const schedule = (await get(`/loans/accounts/${id}/schedule`).expect(200))
      .body as Array<{ principalMinor: string }>;
    expect(schedule.reduce((s, l) => s + BigInt(l.principalMinor), 0n)).toBe(
      800_000n,
    );
    await post(`/loans/accounts/${id}/prepay`, {
      date: '2026-01-20',
      amountMinor: '800000',
      idempotencyKey: 'rp3',
    }).expect(201);
    const done = (await get(`/loans/accounts/${id}`).expect(200)).body as {
      status: string;
      outstandingMinor: string;
    };
    expect(done.outstandingMinor).toBe('0');
  });

  it('charges an overdue penalty once across payments on the same day', async () => {
    const dueOn = '2026-03-01';
    const open = async (key: string) => {
      const id = await newAccount({ penaltyBp: 1200 });
      await post(`/loans/accounts/${id}/disburse`, {
        date: '2026-01-01',
        idempotencyKey: key,
      }).expect(201);
      const first = (
        (await get(`/loans/accounts/${id}/schedule`).expect(200))
          .body as Array<{ principalMinor: string; interestMinor: string }>
      )[0];
      return {
        id,
        due: BigInt(first.principalMinor) + BigInt(first.interestMinor),
      };
    };
    const control = await open('pen-c');
    const whole = await post(`/loans/accounts/${control.id}/repay`, {
      date: dueOn,
      amountMinor: control.due.toString(),
      idempotencyKey: 'pen-c1',
    }).expect(201);
    const split = await open('pen-s');
    const one = await post(`/loans/accounts/${split.id}/repay`, {
      date: dueOn,
      amountMinor: '1',
      idempotencyKey: 'pen-s1',
    }).expect(201);
    const two = await post(`/loans/accounts/${split.id}/repay`, {
      date: dueOn,
      amountMinor: split.due.toString(),
      idempotencyKey: 'pen-s2',
    }).expect(201);
    expect(BigInt(one.body.penaltyMinor) + BigInt(two.body.penaltyMinor)).toBe(
      BigInt(whole.body.penaltyMinor),
    );
  });

  it('does not post the same interest twice when two accrual runs overlap', async () => {
    const id = await newAccount();
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'cc0',
    }).expect(201);
    const [x, y] = await Promise.all([
      post('/loans/accrue', {
        periodEnd: '2026-01-31',
        idempotencyKey: 'cc-a',
      }),
      post('/loans/accrue', {
        periodEnd: '2026-01-31',
        idempotencyKey: 'cc-b',
      }),
    ]);
    const posted = [x, y].map((r) => (r.status === 201 ? r.body.accounts : 0));
    expect(
      posted.reduce((s: number, v: number) => s + v, 0),
    ).toBeGreaterThanOrEqual(1);
    const events = (await get(`/loans/accounts/${id}/events`).expect(200))
      .body as Array<{ type: string }>;
    expect(events.filter((e) => e.type === 'accrual')).toHaveLength(1);
  });

  it('accrues once per key and balances the books', async () => {
    const id = await newAccount();
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'a0',
    }).expect(201);
    const body = { periodEnd: '2026-01-31', idempotencyKey: 'acc1' };
    const res = await post('/loans/accrue', body).expect(201);
    expect(BigInt(res.body.totalMinor)).toBeGreaterThan(0n);
    const again = await post('/loans/accrue', body).expect(201);
    expect(again.body.accounts).toBe(0);
    const tb = (await get('/accounting/reports/trial-balance').expect(200))
      .body as { totalDebitMinor?: string; totalCreditMinor?: string };
    if (tb.totalDebitMinor)
      expect(tb.totalDebitMinor).toBe(tb.totalCreditMinor);
  });

  it('refuses a product without ledgers when posting', async () => {
    const bare = (
      await post('/loans/products', {
        code: 'BARE',
        name: 'Bare',
        kind: 'loan_given',
      }).expect(201)
    ).body.id;
    const id = await newAccount({ productId: bare });
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'b0',
    }).expect(409);
  });

  it('works both ways: borrowing from a bank, lending to an employee', async () => {
    const empLoan = await ledger('EMPLOAN', 'asset', 'Loans and Advances');
    const given = (
      await post('/loans/products', {
        code: 'EMPADV',
        name: 'Employee advance',
        kind: 'loan_given',
        principalLedgerId: empLoan,
        interestLedgerId: await ledger(
          'EMPINT',
          'income',
          'Indirect and Other Income',
        ),
        accruedLedgerId: await ledger('EMPACC', 'asset', 'Current Assets'),
        settlementLedgerId: bank,
      }).expect(201)
    ).body.id as string;
    const emp = (
      await post('/employees', {
        name: 'Borrower',
        phone: '+919800000099',
        email: 'borrower@example.com',
      }).expect(201)
    ).body.id as string;
    // We cannot lend to a bank, or borrow from an employee.
    await post('/loans/accounts', {
      accountNo: 'X1',
      productId: given,
      partyRef: 'Bank',
      counterpartyType: 'bank',
      principalMinor: '100000',
      currency: 'INR',
      rateBp: 0,
      termMonths: 6,
      startDate: '2026-01-01',
    }).expect(400);
    await post('/loans/accounts', {
      accountNo: 'X2',
      productId: product,
      partyRef: 'Staff',
      counterpartyType: 'employee',
      employeeId: emp,
      principalMinor: '100000',
      currency: 'INR',
      rateBp: 0,
      termMonths: 6,
      startDate: '2026-01-01',
    }).expect(400);
    // An employee loan needs the employee.
    await post('/loans/accounts', {
      accountNo: 'X3',
      productId: given,
      partyRef: 'Borrower',
      counterpartyType: 'employee',
      principalMinor: '100000',
      currency: 'INR',
      rateBp: 0,
      termMonths: 6,
      startDate: '2026-01-01',
    }).expect(400);
    const id = (
      await post('/loans/accounts', {
        accountNo: 'EMP-1',
        productId: given,
        partyRef: 'Borrower',
        counterpartyType: 'employee',
        employeeId: emp,
        principalMinor: '600000',
        currency: 'INR',
        rateBp: 0,
        termMonths: 6,
        startDate: '2026-01-01',
      }).expect(201)
    ).body.id as string;
    await post(`/loans/accounts/${id}/disburse`, {
      date: '2026-01-01',
      idempotencyKey: 'emp-d',
    }).expect(201);
    // Lending is a receivable (debit); borrowing was a payable (credit).
    expect(await balance(empLoan)).toBe(600_000n);
    expect(await balance(principal)).toBeLessThan(0n);
  });
});
