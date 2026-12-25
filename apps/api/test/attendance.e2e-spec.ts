import { NotificationsService } from '../src/modules/notifications';
import { ShortageAlertsService } from '../src/modules/attendance/shortage-alerts.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { drainEvents } from './utils/drain-events';
import { AttendancePeriodsService } from '../src/modules/attendance';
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
    expect(days.total).toBe(4);
    expect(days.rows.map((d: { status: string }) => d.status)).toEqual([
      'absent',
      'missing_punch',
      'holiday',
      'present',
    ]);
    expect(days.rows[3]).toMatchObject({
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
    // Network allow-list, then the rotating code, then location with consent.
    const set = (body: object) =>
      send('patch', '/attendance/settings', body).expect(200);
    await send('patch', '/attendance/settings', {
      allowedIps: ['office'],
    }).expect(400);
    await set({ allowedIps: ['192.0.2.0/24'] });
    await as(worker, 'post', '/me/punches').send({}).expect(403);
    await set({ allowedIps: [] });
    await as(worker, 'post', '/me/punches')
      .send({ source: 'qr', code: 'nope' })
      .expect(403);
    await as(worker, 'post', '/me/location-consent').expect(400);
    expect(
      (await send('get', '/attendance/settings').expect(200)).body,
    ).not.toHaveProperty('codeSecret');
    await send('post', '/attendance/geofences', {
      name: 'Office',
      latitude: 22.5726,
      longitude: 88.3639,
      radiusMetres: 200,
    }).expect(201);
    await set({ locationCapture: true, geofenceRequired: true });
    const here = { latitude: 22.5726, longitude: 88.3639 };
    // Not yet agreed: the location is ignored, so the fence cannot be met.
    await as(worker, 'post', '/me/punches').send(here).expect(403);
    await as(worker, 'post', '/me/location-consent').expect(200);
    await as(worker, 'post', '/me/punches')
      .send({ latitude: 23, longitude: 88 })
      .expect(403);
    await as(other, 'post', '/me/punches').send(here).expect(403);
    await as(worker, 'post', '/me/punches')
      .send({ ...here, source: 'mobile' })
      .expect(201);
    // Their own history and schedule, and nobody else's.
    const until = new Date().toISOString().slice(0, 10);
    const span = `from=${until.slice(0, 7)}-01&to=${until}`;
    const history = await as(worker, 'get', `/me/punches?${span}`).expect(200);
    expect(history.body).toHaveLength(1);
    expect(
      (await as(other, 'get', `/me/punches?${span}`).expect(200)).body,
    ).toHaveLength(0);
    await as(worker, 'get', `/me/punches?from=${until}`).expect(400);
    const schedule = await as(worker, 'get', `/me/roster?${span}`).expect(200);
    expect(schedule.body.at(-1).date).toBe(until);
    // A rostered day off is a day off, not a missing shift.
    await send('post', '/attendance/roster', {
      employeeIds: [worker.id],
      from: until,
      to: until,
    }).expect(200);
    const rested = await as(worker, 'get', `/me/roster?${span}`).expect(200);
    expect(rested.body.at(-1).off).toBe(true);
    await set({ locationCapture: false, geofenceRequired: false });
    const code = (await send('get', '/attendance/punch-code').expect(200)).body
      .code;
    await as(other, 'post', '/me/punches')
      .send({ source: 'qr', code })
      .expect(201);
    const batch = {
      deviceId: 'gate-1',
      punches: [
        {
          employeeCode: 'NOBODY',
          punchedAt: '2024-05-01T09:00:00Z',
          externalId: 'd1',
        },
      ],
    };
    expect(
      (await send('post', '/attendance/punches/import', batch).expect(200))
        .body,
    ).toEqual({ added: 0, unknown: ['NOBODY'], locked: 0 });
    const worked = (
      await send('get', `/people/profiles/${worker.id}`).expect(200)
    ).body.employeeCode as string;
    batch.punches[0].employeeCode = worked;
    for (const added of [1, 0])
      expect(
        (await send('post', '/attendance/punches/import', batch).expect(200))
          .body.added,
      ).toBe(added);
    const punched = await as(boss, 'post', '/me/punches').send({}).expect(201);
    const today = punched.body.punchedAt.slice(0, 10) as string;
    const range = `from=${today}&to=${today}`;
    const ids = async (who: { token: string }) =>
      (await as(who, 'get', `/team/days?${range}`).expect(200)).body.rows.map(
        (d: { employeeId: string }) => d.employeeId,
      );
    expect(await ids(boss)).toContain(worker.id);

    // A missed day is corrected only once the manager approves.
    const ask = (body: object) => as(worker, 'post', '/me/requests').send(body);
    const correction = {
      kind: 'regularisation',
      fromDate: '2024-03-05',
      inAt: '2024-03-05T09:00:00Z',
      outAt: '2024-03-05T18:00:00Z',
      reason: 'Forgot to punch',
    };
    await ask({ ...correction, inAt: '2024-04-01T09:00:00Z' }).expect(400);
    const overtime = { kind: 'overtime', fromDate: '2024-03-04', reason: 'x' };
    await ask(overtime).expect(400);
    await ask({ ...overtime, minutes: 45 }).expect(201);
    const asked = await ask(correction).expect(201);
    await ask(correction).expect(409);
    await ask({
      kind: 'work_from_home',
      fromDate: '2024-03-06',
      reason: 'Plumber',
    }).expect(201);
    const inbox = async () =>
      (
        await request(app.getHttpServer())
          .get('/api/v1/approvals/inbox?subject=attendance.request&limit=50')
          .set('Authorization', `Bearer ${boss.token}`)
          .expect(200)
      ).body.rows as { id: string; subjectId: string }[];
    for (const item of await inbox())
      await request(app.getHttpServer())
        .post(`/api/v1/approvals/requests/${item.id}/approve`)
        .set('Authorization', `Bearer ${boss.token}`)
        .send({})
        .expect(200);
    await drainEvents(app, tenant);
    await send('post', '/attendance/shift-assignments', {
      shiftId: (await send('get', '/attendance/shifts').expect(200)).body.find(
        (x: { name: string }) => x.name === 'General',
      ).id,
      targetType: 'employee',
      targetId: worker.id,
      fromDate: '2024-01-01',
    }).expect(201);
    await send('post', '/attendance/days/recalculate', {
      from: '2024-03-05',
      to: '2024-03-06',
      employeeId: worker.id,
    }).expect(200);
    const corrected = (
      await as(worker, 'get', '/me/days?from=2024-03-05&to=2024-03-06').expect(
        200,
      )
    ).body;
    expect(
      corrected.map((d: { status: string; duty: string | null }) => [
        d.status,
        d.duty,
      ]),
    ).toEqual([
      ['present', null],
      ['present', 'work_from_home'],
    ]);
    expect(asked.body.status).toBe('pending');
    expect(await ids(other)).toEqual([]);
    await as(worker, 'get', `/days?${range}`).expect(403);
    await as(worker, 'post', '/punches')
      .send({ employeeId: other.id, punchedAt: '2024-01-01T09:00:00Z' })
      .expect(403);
  });

  it('locks a finished month and then refuses changes to it', async () => {
    const lock = (body: object) =>
      send('post', '/attendance/periods', { month: '2024-01', ...body });
    await lock({ month: '2090-01' }).expect(400);
    // 10 January has only one punch.
    await lock({}).expect(409);
    await lock({ acceptMissingPunches: true }).expect(201);
    await lock({ acceptMissingPunches: true }).expect(409);
    const month = await app
      .get(AttendancePeriodsService, { strict: false })
      .summaries(tenant, '2024-01');
    expect(month!.get(employeeId)!.unpaidUnits).toBeGreaterThan(0);
    const type = (
      await send('post', '/leave/types', {
        name: 'Locked month test',
        allowNegative: true,
      }).expect(201)
    ).body;
    // Leave already approved inside the month cannot be taken back once it is locked.
    const [held] = (
      await app
        .get(TenantDbService, { strict: false })
        .withTenantDb(tenant, (db) =>
          db.execute(
            sql`insert into hr_leave_requests (employee_id, leave_type_id, from_date, to_date, units, leave_year, status)
              values (${employeeId}, ${type.id}, '2024-01-15', '2024-01-15', 1000, 2024, 'approved') returning id`,
          ),
        )
    ).rows as { id: string }[];
    const late = await send('post', `/leave/requests/${held.id}/cancel`).expect(
      409,
    );
    expect(late.body.message).toMatch(/locked/);
    await send('post', '/attendance/punches', {
      employeeId,
      punchedAt: '2024-01-11T09:00:00Z',
    }).expect(409);
    const again = await send('post', '/attendance/days/recalculate', {
      from: '2024-01-08',
      to: '2024-01-11',
      employeeId,
    }).expect(200);
    expect(again.body.days).toBe(0);
    await send('post', '/attendance/periods/2024-01/reopen', {}).expect(400);
    await send('post', '/attendance/periods/2024-01/reopen', {
      reason: 'Missed punch found',
    }).expect(200);
    await send('post', '/attendance/punches', {
      employeeId,
      punchedAt: '2024-01-11T09:00:00Z',
    }).expect(201);
  });

  it('does not lock overtime away without being told to', async () => {
    const general = (
      await send('get', '/attendance/shifts').expect(200)
    ).body.find((x: { name: string }) => x.name === 'General');
    await send('patch', `/attendance/shifts/${general.id}`, {
      overtimeAfterMinutes: 30,
    }).expect(200);
    for (const punchedAt of ['2024-02-05T09:00:00Z', '2024-02-05T22:00:00Z'])
      await send('post', '/attendance/punches', {
        employeeId,
        punchedAt,
      }).expect(201);
    const lock = (body: object) =>
      send('post', '/attendance/periods', {
        month: '2024-02',
        acceptMissingPunches: true,
        ...body,
      });
    const refused = await lock({}).expect(409);
    expect(refused.body.message).toMatch(/overtime/);
    await lock({ acceptUnpaidOvertime: true }).expect(201);
  });

  it('rosters a rotation over assignments and reports shortages', async () => {
    const shifts = (await send('get', '/attendance/shifts').expect(200)).body;
    const id = (name: string) =>
      shifts.find((x: { name: string }) => x.name === name).id as string;
    const rotation = (
      await send('post', '/attendance/rotations', {
        name: 'Two on one off',
        pattern: [id('General'), id('Night'), null],
      }).expect(201)
    ).body.id;
    // Night then General the next morning is fine here: the night ends at 06:00 and General starts at 09:00.
    await send('post', '/attendance/roster/generate', {
      rotationId: rotation,
      employeeIds: [employeeId],
      from: '2031-03-03',
      to: '2031-03-06',
    }).expect(200);
    const plan = (
      await send(
        'get',
        `/attendance/roster?from=2031-03-03&to=2031-03-06&employeeId=${employeeId}`,
      ).expect(200)
    ).body;
    expect(
      plan.rows[0].days.map((p: { shiftId: string | null }) => p.shiftId),
    ).toEqual([id('General'), id('Night'), null, id('General')]);
    await send('patch', `/attendance/shifts/${id('Night')}`, {
      minStaff: 2,
    }).expect(200);
    const short = (
      await send(
        'get',
        '/attendance/roster/shortages?from=2031-03-04&to=2031-03-04',
      ).expect(200)
    ).body;
    expect(short).toEqual([
      expect.objectContaining({ shift: 'Night', needed: 2, planned: 1 }),
    ]);

    // Nobody to tell means no alert; with an address, one per shift and day however often it runs.
    const alerts = app.get(ShortageAlertsService, { strict: false });
    const send1 = jest
      .spyOn(app.get(NotificationsService, { strict: false }), 'sendEmail')
      .mockResolvedValue('');
    const context = {
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      enabledFeatures: new Set(['people', 'leave', 'attendance']),
    } as unknown as TenantContext;
    expect(await alerts.run(context, '2031-03-04')).toBe(0);
    await send('patch', '/attendance/settings', {
      shortageAlertEmails: ['lead@example.com'],
      shortageAlertDays: 1,
    }).expect(200);
    expect(await alerts.run(context, '2031-03-04')).toBe(1);
    expect(await alerts.run(context, '2031-03-04')).toBe(0);
    expect(send1).toHaveBeenCalledTimes(1);
    send1.mockRestore();
  });

  it('shows today, a range summary and the trail', async () => {
    const today = (await send('get', '/attendance/dashboard').expect(200)).body;
    expect(today.people.some((p: { state: string }) => p.state === 'in')).toBe(
      true,
    );
    const range = 'from=2024-01-08&to=2024-01-11';
    const summary = (
      await send('get', `/attendance/reports/summary?${range}`).expect(200)
    ).body;
    expect(
      summary.rows.find(
        (r: { employeeId: string }) => r.employeeId === employeeId,
      ),
    ).toMatchObject({
      present: 1,
      missingPunch: 2,
      absent: 0,
      lateDays: 1,
    });
    const trail = (
      await send(
        'get',
        `/attendance/reports/audit?${range}&employeeId=${employeeId}`,
      ).expect(200)
    ).body;
    expect(trail.rows.length).toBeGreaterThan(0);
    expect(trail.periods.map((p: { action: string }) => p.action)).toContain(
      'reopen',
    );
  });

  it('takes a located check-in only on approved outdoor duty', async () => {
    const me = (
      await send('post', '/employees', {
        name: 'Field Staff',
        phone: '+15550009555',
        email: tenant.ownerEmail,
      }).expect(201)
    ).body.id as string;
    const userId = (
      JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await send('post', '/people/profiles', {
      employeeId: me,
      joiningDate: '2025-01-01',
    }).expect(201);
    await send('put', `/people/profiles/${me}/user-link`, { userId }).expect(
      200,
    );
    const place = { latitude: 22.5726, longitude: 88.3639 };
    await send('post', '/attendance/me/field-checkins', place).expect(409);
    await app
      .get(TenantDbService, { strict: false })
      .withTenantDb(tenant, (db) =>
        db.execute(
          sql`insert into hr_attendance_requests (employee_id, kind, from_date, to_date, reason, status)
            values (${me}, 'outdoor', current_date - 1, current_date + 1, 'site', 'approved')`,
        ),
      );
    await send('patch', '/attendance/settings', {
      locationCapture: true,
    }).expect(200);
    await send('post', '/attendance/me/field-checkins', place).expect(400);
    await send('post', '/attendance/me/location-consent').expect(200);
    await send('post', '/attendance/me/field-checkins', place).expect(201);
    await send('post', '/attendance/me/field-checkins', place).expect(409);
    const today = new Date().toISOString().slice(0, 10);
    const list = (
      await send(
        'get',
        `/attendance/field-checkins?from=${today}&to=${today}`,
      ).expect(200)
    ).body;
    expect(list.rows).toEqual([
      expect.objectContaining({ employeeName: 'Field Staff', ...place }),
    ]);
  });
});
