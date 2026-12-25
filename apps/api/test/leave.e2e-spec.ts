import { sql } from 'drizzle-orm';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { StorageService } from '../src/core/storage/storage.service';
import { LeaveCsvProcessor } from '../src/modules/leave/jobs/leave-csv.processor';
import {
  LEAVE_CSV_QUEUE,
  type LeaveCsvJobData,
} from '../src/modules/leave/jobs/leave-csv.types';
import { LeaveOverviewService } from '../src/modules/leave/overview.service';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { drainEvents } from './utils/drain-events';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Leave (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let employeeId: string;
  let typeId: string;
  let userId: string;
  const link = (id: string, user: string | null) =>
    send('put', `/people/profiles/${id}/user-link`, { userId: user }).expect(
      200,
    );
  const send = (method: 'get' | 'post' | 'put', path: string, body?: object) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const balance = async () =>
    (await send('get', `/leave/balances/${employeeId}?year=2030`).expect(200))
      .body[0];
  // Mon 2030-06-03 to Wed 2030-06-05.
  const range = { fromDate: '2030-06-03', toDate: '2030-06-05' };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['employees', 'people', 'leave'],
    });
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = res.body.accessToken;
    const employee = await send('post', '/employees', {
      name: 'Owner',
      phone: '+15550001000',
      email: tenant.ownerEmail,
    }).expect(201);
    employeeId = employee.body.id;
    userId = (
      JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await link(employeeId, userId);
    const type = await send('post', '/leave/types', { name: 'Casual' }).expect(
      201,
    );
    typeId = type.body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const apply = (extra: object = {}) =>
    send('post', '/leave/me/requests', {
      leaveTypeId: typeId,
      ...range,
      ...extra,
    });

  it('needs a balance, counts working days and refuses overlaps', async () => {
    await apply().expect(409);
    await send('post', '/leave/allocations', {
      employeeId,
      leaveTypeId: typeId,
      leaveYear: 2030,
      units: 4000,
    }).expect(201);
    await send('post', '/leave/holidays', {
      holidayDate: '2030-06-04',
      name: 'Founders day',
    }).expect(201);

    const created = await apply().expect(201);
    expect(created.body).toMatchObject({ units: 2000, status: 'pending' });
    await apply({ toDate: '2030-06-03', halfDay: true }).expect(409);

    // Nobody decides their own leave, not even the owner.
    await send('post', `/leave/requests/${created.body.id}/approve`, {}).expect(
      403,
    );
    await send('post', `/leave/requests/${created.body.id}/cancel`).expect(200);
    await send('post', `/leave/requests/${created.body.id}/cancel`).expect(409);
  });

  it('lets only one of two simultaneous applications spend the balance', async () => {
    const [a, b] = await Promise.all([
      apply({ fromDate: '2030-07-01', toDate: '2030-07-03' }),
      apply({ fromDate: '2030-08-05', toDate: '2030-08-07' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const list = await send('get', '/leave/me/requests?status=pending').expect(
      200,
    );
    expect(list.body.total).toBe(1);
  });

  it('lets the reporting manager approve, and credits a cancellation back', async () => {
    const boss = await send('post', '/employees', {
      name: 'Report',
      phone: '+15550002000',
      email: `report-${tenant.slug}@e2e.test`,
    }).expect(201);
    await send('post', '/leave/allocations', {
      employeeId: boss.body.id,
      leaveTypeId: typeId,
      leaveYear: 2030,
      units: 2000,
    }).expect(201);
    const email = `applicant-${tenant.slug}@e2e.test`;
    const password = 'MemberPass123!';
    await send('post', '/auth/users', {
      email,
      password,
      role: 'member',
    }).expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email, password })
      .expect(201);
    const applicant = login.body.accessToken as string;
    await link(
      boss.body.id,
      (
        JSON.parse(
          Buffer.from(applicant.split('.')[1], 'base64url').toString(),
        ) as { sub: string }
      ).sub,
    );
    const asked = await request(app.getHttpServer())
      .post('/api/v1/leave/me/requests')
      .set('Authorization', `Bearer ${applicant}`)
      .send({ leaveTypeId: typeId, ...range, toDate: '2030-06-03' })
      .expect(201);

    const approved = await send(
      'post',
      `/leave/requests/${asked.body.id}/approve`,
      {},
    ).expect(200);
    expect(approved.body.status).toBe('approved');
    await send('post', `/leave/requests/${asked.body.id}/approve`, {}).expect(
      409,
    );
    await drainEvents(app, tenant);
    // A second pass applies nothing: the ledger takes the leave once.
    await drainEvents(app, tenant);
    const left = async () =>
      (
        await send('get', `/leave/balances/${boss.body.id}?year=2030`).expect(
          200,
        )
      ).body[0].balance;
    expect(await left()).toBe(1000);
    await send('post', `/leave/requests/${asked.body.id}/cancel`).expect(200);
    expect(await left()).toBe(2000);
  });

  it('keeps the balance year of the request', async () => {
    const res = await send('get', '/leave/me/balances?year=2030').expect(200);
    expect(res.body[0].name).toBe('Casual');
    expect((await balance()).leaveTypeId).toBe(typeId);
  });

  it('claims optional holidays up to the quota, each a holiday once approved', async () => {
    const holiday = async (holidayDate: string, name: string) =>
      (
        await send('post', '/leave/holidays', {
          holidayDate,
          name,
          isOptional: true,
        }).expect(201)
      ).body.id as string;
    // Monday to Wednesday.
    const first = await holiday('2031-06-02', 'First');
    const second = await holiday('2031-06-03', 'Second');
    const third = await holiday('2031-06-04', 'Third');
    const claim = (id: string) =>
      send('post', `/leave/me/optional-holidays/${id}/claim`);
    const one = (await claim(first).expect(201)).body.id as string;
    await claim(first).expect(409);
    // A day still waiting to become a holiday cannot also be taken as leave.
    await apply({ fromDate: '2031-06-02', toDate: '2031-06-02' }).expect(409);
    const two = (await claim(second).expect(201)).body.id as string;
    await claim(third).expect(409);
    await send('post', `/leave/me/holiday-claims/${two}/withdraw`).expect(200);
    await claim(third).expect(201);

    const email = `holiday-approver-${tenant.slug}@e2e.test`;
    const password = 'E2eTest!2345';
    await send('post', '/auth/users', {
      email,
      password,
      role: 'admin',
    }).expect(201);
    const other = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    const mine = async () =>
      (await send('get', '/leave/me/optional-holidays').expect(200)).body as {
        used: number;
        claims: { id: string; status: string }[];
      };
    const waiting = (
      await request(app.getHttpServer())
        .get('/api/v1/approvals/inbox')
        .set('Authorization', `Bearer ${other}`)
        .expect(200)
    ).body;
    const rows = (waiting.rows ?? waiting) as {
      id: string;
      subjectId: string;
    }[];
    await request(app.getHttpServer())
      .post(
        `/api/v1/approvals/requests/${rows.find((r) => r.subjectId === one)!.id}/approve`,
      )
      .set('Authorization', `Bearer ${other}`)
      .send({})
      .expect(200);
    await drainEvents(app, tenant);
    expect((await mine()).claims.find((c) => c.id === one)?.status).toBe(
      'approved',
    );
    // Their own holiday now: three days of leave from the Monday cost two.
    await send('post', '/leave/allocations', {
      employeeId,
      leaveTypeId: typeId,
      leaveYear: 2031,
      units: 5000,
    }).expect(201);
    const leave = await apply({
      fromDate: '2031-06-02',
      toDate: '2031-06-03',
    }).expect(201);
    expect(leave.body.units).toBe(1000);
    // Not charged for the holiday, so it cannot be given back while the leave stands.
    await send('post', `/leave/me/holiday-claims/${one}/withdraw`).expect(409);
  });

  it('names colleagues away on the same dates, and exports the balances', async () => {
    const boss = (
      await send('post', '/employees', {
        name: 'Lead',
        phone: '+15550003001',
        email: `lead-${tenant.slug}@e2e.test`,
      }).expect(201)
    ).body.id as string;
    const staff = async (name: string, phone: string) => {
      const id = (
        await send('post', '/employees', {
          name,
          phone,
          email: `${name}-${tenant.slug}@e2e.test`,
          managerId: boss,
        }).expect(201)
      ).body.id as string;
      await send('post', '/leave/allocations', {
        employeeId: id,
        leaveTypeId: typeId,
        leaveYear: 2032,
        units: 5000,
      }).expect(201);
      const added = await app
        .get(TenantDbService, { strict: false })
        .withTenantDb(tenant, (db) =>
          db.execute<{ id: string }>(
            sql`insert into hr_leave_requests (employee_id, leave_type_id, from_date, to_date, units, leave_year)
                values (${id}, ${typeId}, '2032-06-07', '2032-06-08', 2000, 2032) returning id`,
          ),
        );
      return added.rows[0].id;
    };
    const one = await staff('asha', '+15550003002');
    await staff('vik', '+15550003003');
    const found = (
      await send('get', `/leave/team/conflicts?ids=${one}`).expect(200)
    ).body;
    expect(found[one]).toEqual([
      { name: 'vik', fromDate: '2032-06-07', toDate: '2032-06-08' },
    ]);

    const { jobId } = (
      await send('post', '/leave/reports/balances/export', {
        year: 2032,
      }).expect(201)
    ).body;
    await send('get', `/leave/reports/jobs/${jobId}`).expect(200);
    const job = await app
      .get<Queue<LeaveCsvJobData>>(getQueueToken(LEAVE_CSV_QUEUE), {
        strict: false,
      })
      .getJob(jobId);
    const worker = new LeaveCsvProcessor(
      app.get(LeaveOverviewService, { strict: false }),
      app.get(StorageService, { strict: false }),
    );
    const done = await worker.process(job!);
    const { buffer } = await app
      .get(StorageService, { strict: false })
      .getFileBuffer(done.key);
    expect(buffer.toString()).toContain('asha,Casual,5');
  });
});
