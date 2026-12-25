import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import { EcrService } from '../src/modules/payroll/ecr.service';
import { TdsReturnService } from '../src/modules/payroll/tds-return.service';
import { StatementService } from '../src/modules/payroll/statement.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Payroll for several companies (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let basic: string;
  let salaryLedger: string;
  let payable: string;
  let structureId: string;
  let second: string;
  let branch: string;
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
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const person = async (n: number, branchId?: string) => {
    const id = (
      await post('/employees', {
        name: `Worker ${n}`,
        phone: `+9198000007${10 + n}`,
        email: `co${n}@example.com`,
      }).expect(201)
    ).body.id as string;
    await post('/people/profiles', {
      employeeId: id,
      joiningDate: '2026-01-01',
      branchId,
    }).expect(201);
    await post(`/people/profiles/${id}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-01',
    }).expect(201);
    await post(`/payroll/employees/${id}/assignments`, {
      structureId,
      effectiveFrom: '2026-01-01',
      currency: 'INR',
      values: [{ componentId: basic, amountMinor: '30000000' }],
    }).expect(201);
    await put(`/people/profiles/${id}/identifiers`, {
      kind: 'tax_id',
      value: `ABCDE123${n}F`,
    }).expect(200);
    return id;
  };
  const run = async (month: string) => {
    const made = (await post('/payroll/runs', { month }).expect(201)).body;
    await post(`/payroll/runs/${made.id}/approve`, {
      idempotencyKey: `co-${month}`,
    }).expect(201);
    return made as {
      id: string;
      payslips: Array<{
        employeeId: string;
        entityId: string | null;
        tdsMinor: string;
      }>;
    };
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
    const salary = await ledger('SALEXP', 'expense', 'Operating Expenses');
    salaryLedger = salary;
    payable = await ledger('TDSPAY', 'liability', 'Current Liabilities');
    const tds = (
      await post('/payroll/components', {
        code: 'TDS',
        name: 'Tax',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'tds',
        payableLedgerId: payable,
      }).expect(201)
    ).body.id;
    await put('/payroll/settings', {
      netPayableLedgerId: await ledger(
        'NETPAY',
        'liability',
        'Current Liabilities',
      ),
      separateApprover: false,
      employerTan: 'MAIN12345A',
      employerPan: 'MAINP1234A',
    }).expect(200);
    basic = (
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
    structureId = (
      await post('/payroll/structures', {
        code: 'STD',
        name: 'Standard',
        componentIds: [basic, tds],
      }).expect(201)
    ).body.id;
    second = (
      await post('/org/legal-entities', {
        code: 'TWO',
        name: 'Second Company',
        panNumber: 'SECND1234B',
      }).expect(201)
    ).body.id;
    branch = (
      await post('/org/branches', {
        code: 'B2',
        name: 'Second office',
        entityId: second,
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps each company to its own payslips, statement and returns', async () => {
    const stays = await person(1);
    const moves = await person(2);
    const april = await run('2026-04');
    expect(april.payslips.map((p) => p.entityId)).toEqual([null, null]);
    await post(`/people/profiles/${moves}/job-changes`, {
      kind: 'transfer',
      effectiveDate: '2026-05-01',
      branchId: branch,
    }).expect(201);
    const may = await run('2026-05');
    const paidBy = (id: string) =>
      may.payslips.find((p) => p.employeeId === id)!.entityId;
    expect(paidBy(stays)).toBeNull();
    expect(paidBy(moves)).toBe(second);

    const context = { ...tenant, enabledFeatures: new Set<string>() } as never;
    const statements = app.get(StatementService, { strict: false });
    const names = await statements.companiesOf(context, moves);
    expect(names.map((c) => c.id).sort()).toEqual(['main', second].sort());
    expect((await statements.of(context, moves, 2026)).entityId).toBe(second);
    await get(`/payroll/employees/${moves}/statement?year=2026`).expect(200);
    await get(`/payroll/runs/${may.id}/payslips/${moves}/pdf`).expect(200);

    const returns = app.get(TdsReturnService, { strict: false });
    await expect(returns.file(context, 2026, 1, second)).rejects.toThrow(/TAN/);
    await put(`/payroll/companies/${second}/tan`, { tan: 'SECT12345B' }).expect(
      200,
    );
    const withheld = (made: typeof april, id?: string) =>
      String(
        made.payslips
          .filter((p) => !id || p.employeeId === id)
          .reduce((t, p) => t + BigInt(p.tdsMinor), 0n),
      );
    const deposit = (
      serial: string,
      months: Array<[string, string]>,
      entityId?: string,
    ) =>
      post('/payroll/challans', {
        entityId,
        bsrCode: '1234567',
        serial,
        depositedOn: '2026-07-05',
        amountMinor: String(months.reduce((t, [, m]) => t + BigInt(m), 0n)),
        currency: 'INR',
        allocations: months.map(([month, amountMinor]) => ({
          month,
          amountMinor,
        })),
      }).expect(201);
    expect(BigInt(withheld(may, moves))).toBeGreaterThan(0n);
    await deposit('1', [
      ['2026-04', withheld(april)],
      ['2026-05', withheld(may, stays)],
    ]);
    // The main company's deposit does nothing for the second one.
    await expect(returns.file(context, 2026, 1, second)).rejects.toThrow(
      /Deposits do not match/,
    );
    await deposit('2', [['2026-05', withheld(may, moves)]], second);
    const theirs = await returns.file(context, 2026, 1, second);
    const text = theirs.rows.map((r) => r.join(',')).join('\n');
    expect(theirs.employees).toBe(1);
    expect(text).toContain('SECT12345B,SECND1234B');
    expect(text).toContain('Worker 2');
    expect(text).not.toContain('Worker 1');
    expect(text).not.toContain('2026-04,');
    const ours = await returns.file(context, 2026, 1);
    expect(ours.employees).toBe(2);
    await expect(
      app.get(EcrService, { strict: false }).file(context, '2026-04', second),
    ).rejects.toThrow(/No approved provident fund/);

    // A branch edited afterwards does not move a correction of April to the other company.
    await as(token, 'patch', `/people/profiles/${stays}`)
      .send({ branchId: branch })
      .expect(200);
    await post('/payroll/adjustments', {
      employeeId: stays,
      kind: 'arrear',
      amountMinor: '100000',
      currency: 'INR',
      reason: 'Missed',
      month: '2026-04',
      expenseLedgerId: salaryLedger,
      payableLedgerId: payable,
    }).expect(201);
    const fix = (
      await post('/payroll/runs', {
        month: '2026-04',
        supplementary: true,
        employeeIds: [stays],
      }).expect(201)
    ).body;
    expect(fix.payslips[0].entityId).toBeNull();
  });
});
