import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Attendance (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let employeeId: string;

  const send = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['employees', 'people', 'leave', 'attendance'],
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
        name: 'Shift Worker',
        phone: '+15550009000',
        email: `shift-${tenant.slug}@e2e.test`,
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const shift = async (name: string, start: number, end: number) =>
    (
      await send('post', '/attendance/shifts', {
        name,
        segments: [{ start, end }],
        fullDayMinutes: 480,
        halfDayMinutes: 240,
      }).expect(201)
    ).body.id as string;
  const on = async (date: string) =>
    (
      await send(
        'get',
        `/attendance/employees/${employeeId}/shift?date=${date}`,
      ).expect(200)
    ).body.shift?.name ?? null;

  it('resolves the shift from the default and a personal override', async () => {
    const day = await shift('General', 540, 1080);
    const night = await shift('Night', 1320, 1800);
    await send('post', '/attendance/shifts', {
      name: 'Bad',
      segments: [{ start: 600, end: 500 }],
      fullDayMinutes: 480,
      halfDayMinutes: 240,
    }).expect(400);
    await send('post', '/attendance/shift-assignments', {
      shiftId: day,
      targetType: 'default',
      fromDate: '2030-01-01',
    }).expect(201);
    await send('post', '/attendance/shift-assignments', {
      shiftId: night,
      targetType: 'employee',
      targetId: employeeId,
      fromDate: '2030-02-01',
      toDate: '2030-02-28',
    }).expect(201);
    expect(await on('2029-12-31')).toBeNull();
    expect(await on('2030-01-15')).toBe('General');
    expect(await on('2030-02-15')).toBe('Night');
    expect(await on('2030-03-01')).toBe('General');
    // No employee record is linked to the owner's login.
    await send('get', '/attendance/me/shift').expect(404);
  });

  it('computes days from punches, holidays and leave, and never changes a punch', async () => {
    // The default shift above is 09:00 to 18:00 in UTC; 7 to 11 January 2030 is Monday to Friday.
    await send('patch', '/attendance/settings', {
      trackingFrom: '2020-01-01',
    }).expect(200);
    await send('post', '/attendance/shift-assignments', {
      shiftId: (await send('get', '/attendance/shifts').expect(200)).body.find(
        (x: { name: string }) => x.name === 'General',
      ).id,
      targetType: 'employee',
      targetId: employeeId,
      fromDate: '2024-01-01',
      toDate: '2024-12-31',
    }).expect(201);
    await send('post', '/leave/holidays', {
      holidayDate: '2024-01-09',
      name: 'Founders day',
    }).expect(201);
    const punch = (punchedAt: string) =>
      send('post', '/attendance/punches', { employeeId, punchedAt });
    await punch('2024-01-08T09:30:00Z').expect(201);
    await punch('2024-01-08T09:30:20Z').expect(409);
    await punch('2024-01-08T19:00:00Z').expect(201);
    await punch('2024-01-10T09:00:00Z').expect(201);
    await send('post', '/attendance/days/recalculate', {
      from: '2024-01-08',
      to: '2024-01-11',
      employeeId,
    }).expect(200);
    const days = (
      await send(
        'get',
        `/attendance/days?from=2024-01-08&to=2024-01-11&employeeId=${employeeId}`,
      ).expect(200)
    ).body;
    expect(days.map((d: { status: string }) => d.status)).toEqual([
      'present',
      'holiday',
      'missing_punch',
      'absent',
    ]);
    expect(days[0]).toMatchObject({
      lateMinutes: 30,
      workedMinutes: 570,
      employeeName: 'Shift Worker',
    });
    await expect(
      app
        .get(TenantDbService, { strict: false })
        .withTenantDb(tenant, (db) => db.execute(sql`delete from hr_punches`)),
    ).rejects.toThrow();
  });

  it('lets a member punch for themselves only, and shows a manager their line', async () => {
    const login = async (email: string, password: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('x-tenant-id', tenant.slug)
          .send({ email, password })
          .expect(201)
      ).body.accessToken as string;
    const person = async (name: string, managerId?: string) => {
      const email = `${name}-${tenant.slug}@e2e.test`;
      const password = 'MemberPass123!';
      await send('post', '/auth/users', {
        email,
        password,
        role: 'member',
      }).expect(201);
      const id = (
        await send('post', '/employees', {
          name,
          phone: '+15550009100',
          email,
          managerId,
        }).expect(201)
      ).body.id as string;
      const memberToken = await login(email, password);
      const userId = (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${memberToken}`)
          .expect(200)
      ).body.userId as string;
      await send('post', '/people/profiles', {
        employeeId: id,
        joiningDate: '2024-01-01',
      }).expect(201);
      await send('put', `/people/profiles/${id}/user-link`, {
        userId,
      }).expect(200);
      return { id, token: memberToken };
    };
    const boss = await person('boss');
    const worker = await person('worker', boss.id);
    const other = await person('other');
    const as = (who: { token: string }, method: 'get' | 'post', path: string) =>
      request(app.getHttpServer())
        [method](`/api/v1/attendance${path}`)
        .set('Authorization', `Bearer ${who.token}`);
    // The time is the server's: a caller cannot send one.
    await as(worker, 'post', '/me/punches')
      .send({ punchedAt: '2020-01-01T00:00:00Z' })
      .expect(400);
    const punched = await as(worker, 'post', '/me/punches')
      .send({})
      .expect(201);
    const today = punched.body.punchedAt.slice(0, 10) as string;
    const range = `from=${today}&to=${today}`;
    const ids = async (who: { token: string }) =>
      (await as(who, 'get', `/team/days?${range}`).expect(200)).body.map(
        (d: { employeeId: string }) => d.employeeId,
      );
    expect(await ids(boss)).toContain(worker.id);
    expect(await ids(other)).toEqual([]);
    await as(worker, 'get', `/days?${range}`).expect(403);
    await as(worker, 'post', '/punches')
      .send({ employeeId: other.id, punchedAt: '2024-01-01T09:00:00Z' })
      .expect(403);
  });
});
