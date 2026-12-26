import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Payroll minimum wage (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const call = (method: 'get' | 'post' | 'put' | 'patch', url: string) =>
    api()[method](`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const get = (url: string) => call('get', url);
  const post = (url: string, body: object = {}) => call('post', url).send(body);
  const put = (url: string, body: object) => call('put', url).send(body);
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
  let basic: string;
  let structureId: string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['payroll', 'people', 'employees', 'departments', 'accounting'],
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
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    await put('/payroll/settings', { ptState: 'WB' }).expect(200);
    const wages = await ledger('WAGES', 'expense', 'Operating Expenses');
    basic = (
      await post('/payroll/components', {
        code: 'BASIC',
        name: 'Basic',
        kind: 'earning',
        calc: 'fixed',
        tags: ['basic'],
        taxable: true,
        countsInGross: true,
        expenseLedgerId: wages,
      }).expect(201)
    ).body.id;
    structureId = (
      await post('/payroll/structures', {
        code: 'STD',
        name: 'Standard',
        componentIds: [basic],
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const hire = async (n: number, amount: string, wageCategory?: string) => {
    const id = (
      await post('/employees', {
        name: `Worker ${n}`,
        phone: `+91980000091${n}`,
        email: `w${n}@example.com`,
      }).expect(201)
    ).body.id as string;
    await post('/people/profiles', {
      employeeId: id,
      joiningDate: '2026-01-01',
    }).expect(201);
    await post(`/people/profiles/${id}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-09',
    }).expect(201);
    await post(`/payroll/employees/${id}/assignments`, {
      structureId,
      effectiveFrom: '2026-09-01',
      currency: 'INR',
      wageCategory,
      values: [{ componentId: basic, amountMinor: amount }],
    }).expect(201);
    return id;
  };

  it('refuses a rule that is not a set of rates by category', async () => {
    for (const value of [
      {},
      { rates: {} },
      { rates: { expert: { monthlyMinor: '1' } } },
      { rates: { unskilled: null } },
      { rates: { unskilled: { monthly: '1' } } },
    ])
      await post('/payroll/rules', {
        key: 'min_wage.WB',
        value,
        effectiveFrom: '2026-01-01',
      }).expect(400);
  });

  it('warns on the payslips below the state minimum, from its date', async () => {
    const low = await hire(1, '900000', 'unskilled');
    const met = await hire(2, '1000000', 'unskilled');
    const unset = await hire(3, '900000', 'skilled');
    const none = await hire(4, '900000');
    await post('/payroll/rules', {
      key: 'min_wage.wb',
      value: { rates: { unskilled: { monthlyMinor: '1000000' } } },
      effectiveFrom: '2026-09-01',
    }).expect(201);
    const run = (await post('/payroll/runs', { month: '2026-09' }).expect(201))
      .body as {
      payslips: Array<{ employeeId: string; warnings: { code: string }[] }>;
    };
    const codes = (id: string) =>
      run.payslips
        .find((p) => p.employeeId === id)!
        .warnings.map((w) => w.code)
        .filter((c) => c.includes('MINIMUM'));
    expect(codes(low)).toEqual(['BELOW_MINIMUM_WAGE']);
    expect(codes(met)).toEqual([]);
    expect(codes(unset)).toEqual(['MINIMUM_WAGE_NOT_SET']);
    expect(codes(none)).toEqual([]);
  });

  it('keeps a category across a revision until it is taken off', async () => {
    const id = await hire(5, '900000', 'unskilled');
    const revise = (effectiveFrom: string, wageCategory?: null) =>
      post(`/payroll/employees/${id}/assignments`, {
        structureId,
        effectiveFrom,
        currency: 'INR',
        wageCategory,
        values: [{ componentId: basic, amountMinor: '900000' }],
      }).expect(201);
    expect((await revise('2026-10-01')).body.wageCategory).toBe('unskilled');
    expect((await revise('2026-11-01', null)).body.wageCategory).toBeNull();
  });
});
