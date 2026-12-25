import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { LeaveAccrualService } from '../src/modules/leave';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Leave accrual (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let employeeId: string;
  let typeId: string;

  const send = (method: 'get' | 'post', path: string, body?: object) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const run = (today: string) =>
    app.get(LeaveAccrualService, { strict: false }).run(tenant, today);
  const balance = async (year: number) =>
    (
      await send('get', `/leave/balances/${employeeId}?year=${year}`).expect(
        200,
      )
    ).body.find((b: { leaveTypeId: string }) => b.leaveTypeId === typeId)
      .balance as number;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['employees', 'people', 'leave'],
    });
    token = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    employeeId = (
      await send('post', '/employees', {
        name: 'Accrues',
        phone: '+15550008000',
        email: `accrues-${tenant.slug}@e2e.test`,
      }).expect(201)
    ).body.id;
    await send('post', '/people/profiles', {
      employeeId,
      joiningDate: '2024-04-16',
    }).expect(201);
    typeId = (
      await send('post', '/leave/types', { name: 'Earned' }).expect(201)
    ).body.id;
    await send('post', `/leave/types/${typeId}/policies`, {
      effectiveFrom: '2024-04-01',
      accrual: 'monthly',
      annualUnits: 15000,
      carryForwardMaxUnits: 4000,
      carryForwardExpiryMonths: 3,
      encashMaxUnits: 2000,
    }).expect(201);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('accrues month by month from a mid-month join, once', async () => {
    await run('2024-06-10');
    // Half of April (rounded to half a day) plus May and June at 1.25.
    expect(await balance(2024)).toBe(500 + 1250 + 1250);
    expect((await run('2024-06-20')).posted).toBe(0);
  });

  it('closes the year, carries up to the cap and lapses what stays unused', async () => {
    await run('2025-04-02');
    expect(await balance(2024)).toBe(0);
    // 4000 carried plus April of the new year.
    expect(await balance(2025)).toBe(4000 + 1250);
    expect((await run('2025-04-03')).posted).toBe(0);
    await run('2025-07-01');
    // The carried leave lapsed; April to July remain.
    expect(await balance(2025)).toBe(4 * 1250);
  });

  it('does not lapse carried leave that was already encashed', async () => {
    const type = (
      await send('post', '/leave/types', { name: 'Privilege' }).expect(201)
    ).body.id as string;
    await send('post', `/leave/types/${type}/policies`, {
      effectiveFrom: '2024-04-01',
      accrual: 'yearly',
      annualUnits: 4000,
      carryForwardMaxUnits: 4000,
      carryForwardExpiryMonths: 3,
      encashMaxUnits: 4000,
    }).expect(201);
    await run('2024-06-01');
    await run('2025-04-02');
    await send('post', '/leave/encashments', {
      employeeId,
      leaveTypeId: type,
      leaveYear: 2025,
      units: 4000,
    }).expect(201);
    await run('2025-07-01');
    const balances = await send(
      'get',
      `/leave/balances/${employeeId}?year=2025`,
    ).expect(200);
    const own = balances.body.find(
      (b: { leaveTypeId: string }) => b.leaveTypeId === type,
    );
    // This year's grant of 4 days is still there; nothing more was taken for the lapse.
    expect(own.balance).toBe(4000);
  });

  it('encashes within the cap and the balance', async () => {
    const encash = (units: number) =>
      send('post', '/leave/encashments', {
        employeeId,
        leaveTypeId: typeId,
        leaveYear: 2025,
        units,
      });
    await encash(3000).expect(409);
    await encash(1500).expect(201);
    await encash(1000).expect(409);
    expect(await balance(2025)).toBe(5000 - 1500);
  });
});
