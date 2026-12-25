import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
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
    method: 'get' | 'post' | 'patch' | 'delete',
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
});
