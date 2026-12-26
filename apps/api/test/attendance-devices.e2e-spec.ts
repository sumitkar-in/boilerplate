import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  DEVICE_IMPORT_QUEUE,
  DeviceImportProcessor,
  DeviceIntakeService,
} from '../src/modules/attendance';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Collector = {
  listen: (port: number, done: () => void) => void;
  address: () => AddressInfo;
  close: () => void;
};
const { createCollector } = require(
  resolve(__dirname, '../../../scripts/attendance/device-collector.js'),
) as { createCollector: (options: object) => Collector };

describe('Attendance terminals (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let apiUrl: string;
  let apiKey: string;
  let keyId: string;
  let collector: Collector;
  const people: Record<string, string> = {};

  const send = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  /** What a terminal does: post lines and read the answer. */
  const push = async (serial: string, lines: string[], table = 'ATTLOG') => {
    const res = await fetch(
      `http://127.0.0.1:${collector.address().port}/iclock/cdata?SN=${serial}&table=${table}`,
      { method: 'POST', body: lines.join('\n') },
    );
    return { status: res.status, text: await res.text() };
  };
  const line = (user: string, time: string, verify = 1) =>
    `${user}\t${time}\t0\t${verify}\t0`;
  const punches = async (who: string, date: string) => {
    const rows = await app.get(TenantDbService).withTenantDb(tenant, (db) =>
      db.execute(
        sql`SELECT punched_at FROM hr_punches WHERE employee_id = ${people[who]}
            AND punched_at::date = ${date} ORDER BY punched_at`,
      ),
    );
    return (rows.rows as { punched_at: string }[]).map((r) => ({
      punchedAt: new Date(r.punched_at).toISOString(),
    }));
  };

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0);
    apiUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');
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
    for (const [i, name] of ['Asha', 'Bilal'].entries())
      people[name] = (
        await send('post', '/employees', {
          name,
          phone: `+1555000910${i}`,
          email: `${name}-${tenant.slug}@e2e.test`,
        }).expect(201)
      ).body.id;
    const key = (
      await send('post', '/api-keys', {
        name: 'Collector',
        permissions: ['attendance:devices:create'],
      }).expect(201)
    ).body;
    apiKey = key.key;
    keyId = key.id;
    collector = createCollector({
      apiUrl,
      tenant: tenant.slug,
      apiKey,
      serials: ['FP1', 'FACE1', 'CARD1', 'NOTREG'],
      log: { info: () => {}, warn: () => {}, error: () => {} },
    });
    await new Promise<void>((done) => collector.listen(0, done));
  });

  afterAll(async () => {
    collector.close();
    await teardownTestTenant(tenant);
    await app.close();
  });

  const devices: Record<string, string> = {};

  it('keeps terminals off until the company turns them on', async () => {
    for (const [serial, kind] of [
      ['FP1', 'fingerprint'],
      ['FACE1', 'face'],
      ['CARD1', 'card'],
    ])
      devices[serial] = (
        await send('post', '/attendance/devices', {
          serial,
          name: serial,
          kind,
          timeZone: 'Asia/Kolkata',
        }).expect(201)
      ).body.id;
    expect((await push('FP1', [line('7', '2026-03-02 09:00:00')])).status).toBe(
      503,
    );
    await send('patch', '/attendance/settings', { deviceCapture: true }).expect(
      200,
    );
  });

  it('needs recorded agreement to enrol somebody', async () => {
    const enrolment = {
      deviceUser: '7',
      employeeId: people.Asha,
      fromDate: '2026-01-01',
    };
    await send('post', '/attendance/device-enrolments', enrolment).expect(400);
    await send('post', '/attendance/device-enrolments', {
      ...enrolment,
      consentedOn: '2026-01-01',
    }).expect(201);
  });

  it('turns pushes from all three kinds of terminal into punches in the right time zone', async () => {
    expect(await push('FP1', [line('7', '2026-03-02 09:00:00')])).toEqual({
      status: 200,
      text: 'OK: 1',
    });
    await push('FACE1', [line('7', '2026-03-02 13:00:00', 15)]);
    await push('CARD1', [line('7', '2026-03-02 18:00:00', 4)]);
    expect(
      (await punches('Asha', '2026-03-02')).map((p) => p.punchedAt),
    ).toEqual([
      '2026-03-02T03:30:00.000Z',
      '2026-03-02T07:30:00.000Z',
      '2026-03-02T12:30:00.000Z',
    ]);
  });

  it('adds nothing when the same reads are sent again or uploaded as a file', async () => {
    await push('FP1', [line('7', '2026-03-02 09:00:00')]);
    const { jobId } = (
      await send('post', '/attendance/device-imports', {
        deviceId: devices.FP1,
        log: `${line('7', '2026-03-02 09:00:00')}\n${line('7', '2026-03-03 09:00:00')}\nnot a line`,
      }).expect(201)
    ).body;
    const job = await app
      .get<Queue>(getQueueToken(DEVICE_IMPORT_QUEUE))
      .getJob(jobId);
    const result = await new DeviceImportProcessor(
      app.get(DeviceIntakeService),
    ).process(job!);
    expect(result).toMatchObject({
      read: 2,
      received: 1,
      added: 1,
      badLines: [3],
    });
    expect(await punches('Asha', '2026-03-02')).toHaveLength(3);
    await send('get', `/attendance/device-imports/${jobId}`).expect(200);
  });

  it('holds reads from an unknown number until it is enrolled, following a card that changes hands', async () => {
    await push('CARD1', [
      line('900', '2026-03-02 09:00:00', 4),
      line('900', '2026-04-02 09:00:00', 4),
    ]);
    const waiting = (
      await send('get', '/attendance/device-reads/waiting').expect(200)
    ).body;
    expect(waiting).toEqual([
      expect.objectContaining({ deviceUser: '900', reads: 2 }),
    ]);
    for (const [who, fromDate] of [
      ['Asha', '2026-03-01'],
      ['Bilal', '2026-04-01'],
    ])
      await send('post', '/attendance/device-enrolments', {
        deviceId: devices.CARD1,
        deviceUser: '900',
        employeeId: people[who],
        fromDate,
        consentedOn: fromDate,
      }).expect(201);
    expect(
      (
        await send('post', `/attendance/devices/${devices.CARD1}/apply`).expect(
          200,
        )
      ).body,
    ).toMatchObject({
      added: 2,
      unmatched: 0,
    });
    expect(await punches('Asha', '2026-03-02')).toHaveLength(4);
    expect(await punches('Bilal', '2026-04-02')).toHaveLength(1);
    expect(await punches('Asha', '2026-04-02')).toHaveLength(0);
  });

  it('does not count a terminal reading the same person twice', async () => {
    await push('FP1', [
      line('7', '2026-03-05 09:00:00'),
      line('7', '2026-03-05 09:00:04'),
      line('7', '2026-03-05 18:00:00'),
    ]);
    expect(await punches('Asha', '2026-03-05')).toHaveLength(3);
    const month = (
      await send(
        'get',
        `/attendance/days?from=2026-03-05&to=2026-03-05`,
      ).expect(200)
    ).body;
    expect(JSON.stringify(month)).toContain('2026-03-05T12:30:00.000Z');
  });

  it('answers the first request with what to send, and swallows large uploads that are not the log', async () => {
    const at = `http://127.0.0.1:${collector.address().port}/iclock/cdata?SN=FP1`;
    const hello = await (await fetch(`${at}&options=all`)).text();
    expect(hello).toContain('GET OPTION FROM: FP1\nStamp=0\n');
    const photo = await fetch(`${at}&table=ATTPHOTO`, {
      method: 'POST',
      body: 'x'.repeat(3_000_000),
    });
    expect([photo.status, await photo.text()]).toEqual([200, 'OK']);
  });

  it('does not acknowledge a push it cannot read', async () => {
    expect((await push('CARD1', ['7\t09/03/2026 09:00'])).status).toBe(503);
  });

  it('keeps a night shift on one day and leaves a locked month waiting', async () => {
    const shiftId = (
      await send('post', '/attendance/shifts', {
        name: 'Night',
        segments: [{ start: 1320, end: 1800 }],
        fullDayMinutes: 420,
        halfDayMinutes: 210,
      }).expect(201)
    ).body.id;
    await send('post', '/attendance/shift-assignments', {
      shiftId,
      targetType: 'employee',
      targetId: people.Bilal,
      fromDate: '2026-05-01',
    }).expect(201);
    await send('post', '/attendance/device-enrolments', {
      deviceUser: '55',
      employeeId: people.Bilal,
      fromDate: '2026-01-01',
      consentedOn: '2026-01-01',
    }).expect(201);
    await send('patch', '/attendance/settings', {
      trackingFrom: '2026-05-01',
    }).expect(200);
    await push('FP1', [
      line('55', '2026-05-04 22:00:00'),
      line('55', '2026-05-05 06:00:00'),
    ]);
    const day = await app.get(TenantDbService).withTenantDb(tenant, (db) =>
      db.execute(
        sql`SELECT worked_minutes FROM hr_attendance_days
            WHERE employee_id = ${people.Bilal} AND work_date = '2026-05-04'`,
      ),
    );
    expect(Number(day.rows[0]?.worked_minutes)).toBeGreaterThanOrEqual(420);

    await send('post', '/attendance/periods', {
      month: '2026-06',
      acceptMissingPunches: true,
      acceptUnpaidOvertime: true,
    }).expect(201);
    await push('FP1', [line('55', '2026-06-10 09:00:00')]);
    expect(await punches('Bilal', '2026-06-10')).toHaveLength(0);
    const waiting = (
      await send('get', '/attendance/device-reads/waiting').expect(200)
    ).body;
    expect(waiting).toContainEqual(
      expect.objectContaining({ deviceUser: '55', reads: 1 }),
    );
  });

  it('removes a wrong enrolment only while nothing was punched under it, and switches a terminal off', async () => {
    const enrol = async (deviceUser: string) =>
      (
        await send('post', '/attendance/device-enrolments', {
          deviceUser,
          employeeId: people.Asha,
          fromDate: '2026-01-01',
          consentedOn: '2026-01-01',
        }).expect(201)
      ).body.id;
    await send(
      'delete',
      `/attendance/device-enrolments/${await enrol('999')}`,
    ).expect(200);
    const used = (
      await send('get', '/attendance/device-enrolments?search=55').expect(200)
    ).body.rows[0].id;
    await send('delete', `/attendance/device-enrolments/${used}`).expect(409);
    await send('put', `/attendance/devices/${devices.FP1}`, {
      serial: 'FP1',
      name: 'FP1',
      kind: 'fingerprint',
      timeZone: 'Asia/Kolkata',
      isActive: false,
    }).expect(200);
    await send('post', '/attendance/device-imports', {
      deviceId: devices.FP1,
      log: line('55', '2026-05-06 09:00:00'),
    }).expect(409);
  });

  it('takes nothing from unlisted or unregistered terminals, other tables, or a revoked key', async () => {
    expect(
      (await push('STRANGER', [line('7', '2026-03-09 09:00:00')])).status,
    ).toBe(403);
    expect(
      (await push('NOTREG', [line('7', '2026-03-09 09:00:00')])).status,
    ).toBe(503);
    expect((await push('FP1', ['FP PIN=7\tTMP=secret'], 'OPERLOG')).text).toBe(
      'OK',
    );
    await send('delete', `/api-keys/${keyId}`).expect(200);
    expect((await push('FP1', [line('7', '2026-03-09 09:00:00')])).status).toBe(
      503,
    );
    expect(await punches('Asha', '2026-03-09')).toHaveLength(0);
  });
});
