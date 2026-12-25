import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

// A week that starts in September and ends in October.
const WEEK = '2026-09-28';
const WORKED = [
  '2026-09-28',
  '2026-09-29',
  '2026-09-30',
  '2026-10-01',
  '2026-10-02',
];

describe('Payroll weekly wages (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let worker: string;
  let advances: string;
  let bank: string;
  const api = () => request(app.getHttpServer());
  const call = (method: 'get' | 'post' | 'put' | 'patch', url: string) =>
    api()[method](`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const get = (url: string) => call('get', url);
  const post = (url: string, body: object = {}) => call('post', url).send(body);
  const put = (url: string, body: object) => call('put', url).send(body);
  const patch = (url: string, body: object) => call('patch', url).send(body);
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
  const punch = async (date: string) => {
    for (const at of ['09:00:00', '18:00:00'])
      await post('/attendance/punches', {
        employeeId: worker,
        punchedAt: `${date}T${at}Z`,
      }).expect(201);
  };
  const lock = (month: string) =>
    post('/attendance/periods', {
      month,
      acceptMissingPunches: true,
      acceptUnpaidOvertime: true,
    }).expect(201);
  const prepareRun = async (month: string) =>
    (await post('/payroll/runs', { month }).expect(201)).body as {
      id: string;
      payslips: Array<{ grossMinor: string; netMinor: string }>;
    };
  const approve = (id: string) =>
    post(`/payroll/runs/${id}/approve`, { idempotencyKey: `approve-${id}` });
  const week = (weekStart: string) =>
    post('/payroll/weekly', { weekStart }).expect(201);
  const pay = (weekStart: string) =>
    post('/payroll/weekly/pay', { weekStart, ledgerId: bank });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: [
        'payroll',
        'people',
        'employees',
        'departments',
        'accounting',
        'attendance',
        'leave',
      ],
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
    await post('/payroll/rules/install').expect(201);
    const wages = await ledger('WAGES', 'expense', 'Operating Expenses');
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
        expenseLedgerId: wages,
      }).expect(201)
    ).body.id;
    const structureId = (
      await post('/payroll/structures', {
        code: 'DAY',
        name: 'Day wage',
        componentIds: [basic],
      }).expect(201)
    ).body.id;
    worker = (
      await post('/employees', {
        name: 'Day Worker',
        phone: '+919800000903',
        email: 'daily@example.com',
      }).expect(201)
    ).body.id;
    await post('/people/profiles', {
      employeeId: worker,
      joiningDate: '2026-01-01',
    }).expect(201);
    await post(`/people/profiles/${worker}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-09',
    }).expect(201);
    const assignment = {
      structureId,
      effectiveFrom: '2026-09-01',
      currency: 'INR',
      values: [{ componentId: basic, amountMinor: '100000' }],
    };
    // Weekly pay is for wages worked out by the day or hour.
    await post(`/payroll/employees/${worker}/assignments`, {
      ...assignment,
      payFrequency: 'weekly',
    }).expect(400);
    await post(`/payroll/employees/${worker}/assignments`, {
      ...assignment,
      payBasis: 'daily',
      payFrequency: 'weekly',
    }).expect(201);
    const shift = (
      await post('/attendance/shifts', {
        name: 'Office',
        segments: [{ start: 540, end: 1080 }],
        fullDayMinutes: 480,
        halfDayMinutes: 240,
      }).expect(201)
    ).body.id;
    await post('/attendance/shift-assignments', {
      shiftId: shift,
      targetType: 'default',
      fromDate: '2026-01-01',
    }).expect(201);
    await patch('/attendance/settings', { trackingFrom: '2026-07-01' }).expect(
      200,
    );
    // The fifth of October is worked too, and never paid by the week in time.
    for (const date of [...WORKED, '2026-10-05']) await punch(date);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('pays a week on account and takes each part back from its month', async () => {
    const prepared = (await week(WEEK)).body;
    // Three days of September and two of October, at 80% of 1,000.00 a day.
    expect(prepared.rows).toMatchObject([
      { month: '2026-09', earnedMinor: '300000', amountMinor: '240000' },
      { month: '2026-10', earnedMinor: '200000', amountMinor: '160000' },
    ]);
    await put('/payroll/settings', { separateApprover: true }).expect(200);
    await pay(WEEK).expect(403);
    await put('/payroll/settings', { separateApprover: false }).expect(200);

    await lock('2026-09');
    const stale = await prepareRun('2026-09');
    expect((await pay(WEEK).expect(201)).body.paid).toBe(2);
    expect((await pay(WEEK).expect(201)).body.paid).toBe(0);
    expect((await week(WEEK)).body.skipped).toMatchObject([
      { reason: 'ALREADY_PREPARED' },
      { reason: 'ALREADY_PREPARED' },
    ]);
    expect(await balance(advances)).toBe(400000n);

    // The draft from before the payment would pay the wage again.
    await approve(stale.id).expect(409);
    const september = await prepareRun('2026-09');
    expect(september.payslips[0]).toMatchObject({
      grossMinor: '300000',
      netMinor: '60000',
    });
    await approve(september.id).expect(201);
    await lock('2026-10');
    const october = await prepareRun('2026-10');
    expect(october.payslips[0]).toMatchObject({
      grossMinor: '300000',
      netMinor: '140000',
    });
    await approve(october.id).expect(201);
    expect(await balance(advances)).toBe(0n);
  });

  it('does not pay a week of a month already paid, and a settlement takes back what was', async () => {
    await week('2026-10-05');
    expect((await pay('2026-10-05').expect(201)).body).toMatchObject({
      paid: 0,
      skipped: [{ reason: 'MONTH_ALREADY_PAID' }],
    });

    await punch('2026-11-02');
    await punch('2026-11-03');
    await week('2026-11-02');
    expect((await pay('2026-11-02').expect(201)).body.paid).toBe(1);
    await patch(`/people/profiles/${worker}`, {
      leavingDate: '2026-11-06',
    }).expect(200);
    await post(`/attendance/periods/2026-11/people/${worker}`, {
      upTo: '2026-11-06',
      acceptMissingPunches: true,
      acceptUnpaidOvertime: true,
    }).expect(201);
    const settled = (
      await post('/payroll/settlements', { employeeId: worker }).expect(201)
    ).body;
    expect(settled.payslips[0]).toMatchObject({
      grossMinor: '200000',
      netMinor: '40000',
    });
  });

  it('leaves a flat allowance to the month, even where a formula reads it', async () => {
    const wages = (await get('/accounting/ledgers?search=WAGES').expect(200))
      .body.rows[0].id as string;
    const component = async (body: object) =>
      (
        await post('/payroll/components', {
          kind: 'earning',
          taxable: true,
          countsInGross: true,
          expenseLedgerId: wages,
          ...body,
        }).expect(201)
      ).body.id as string;
    // A flat allowance, and a formula that reads it: neither may break the week or repeat the flat part.
    const flat = await component({
      code: 'PHONE',
      name: 'Phone',
      calc: 'fixed',
      prorate: false,
    });
    const share = await component({
      code: 'PHONESHARE',
      name: 'On phone',
      calc: 'formula',
      formula: 'PHONE * 2',
    });
    const listed = (await get('/payroll/components').expect(200)).body as
      | Array<{ id: string; code: string }>
      | { rows: Array<{ id: string; code: string }> };
    const basic = (Array.isArray(listed) ? listed : listed.rows).find(
      (c) => c.code === 'BASIC',
    )!.id;
    const structureId = (
      await post('/payroll/structures', {
        code: 'FLAT',
        name: 'With a flat allowance',
        componentIds: [basic, flat, share],
      }).expect(201)
    ).body.id;
    const other = (
      await post('/employees', {
        name: 'Second Worker',
        phone: '+919800000904',
        email: 'second@example.com',
      }).expect(201)
    ).body.id;
    await post('/people/profiles', {
      employeeId: other,
      joiningDate: '2026-01-01',
    }).expect(201);
    await post(`/people/profiles/${other}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-12',
    }).expect(201);
    await post(`/payroll/employees/${other}/assignments`, {
      structureId,
      effectiveFrom: '2026-12-01',
      currency: 'INR',
      payBasis: 'daily',
      payFrequency: 'weekly',
      values: [
        { componentId: basic, amountMinor: '100000' },
        { componentId: flat, amountMinor: '50000' },
      ],
    }).expect(201);
    for (const at of ['09:00:00', '18:00:00'])
      await post('/attendance/punches', {
        employeeId: other,
        punchedAt: `2026-12-07T${at}Z`,
      }).expect(201);
    const { rows } = (await week('2026-12-07')).body;
    expect(rows).toMatchObject([
      { earnedMinor: '100000', amountMinor: '80000' },
    ]);
  });
});
