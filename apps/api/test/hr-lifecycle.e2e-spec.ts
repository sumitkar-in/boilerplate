import { TenantDbService } from '../src/core/database/tenant-db.service';
import { EmployeesService } from '../src/modules/employees/employees.service';
import { INestApplication } from '@nestjs/common';
import { Client } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { JobChangesService } from '../src/modules/people/job-changes.service';
import { IdentifiersService } from '../src/modules/people/identifiers.service';
import { drainEvents } from './utils/drain-events';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Entry = {
  event: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
};

describe('HR transfers, promotions and status (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let n = 0;
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const api = () => request(app.getHttpServer());
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);
  const hire = async (profile: object = {}) => {
    const id = (
      await post('/employees', {
        name: `Worker ${++n}`,
        phone: `+9197000000${10 + n}`,
        email: `worker${n}-${tenant.slug}@example.com`,
      }).expect(201)
    ).body.id as string;
    await post('/people/profiles', {
      employeeId: id,
      joiningDate: '2025-01-06',
      ...profile,
    }).expect(201);
    return id;
  };
  const history = async (id: string) =>
    (await get(`/people/profiles/${id}/history`).expect(200)).body as Entry[];
  const named = async (url: string, name: string) =>
    (await post(url, { name }).expect(201)).body.id as string;

  const context = () =>
    ({
      tenantId: tenant.tenantId,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      enabledFeatures: new Set(['people']),
    }) as unknown as TenantContext;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['people', 'employees', 'departments', 'accounting', 'assets'],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('records direct edits of designation and department', async () => {
    const id = await hire({ workTime: 'part_time' });
    const lead = await named('/people/designations', 'Lead');
    const sales = await named('/departments', 'Field sales');
    await patch(`/people/profiles/${id}`, { designationId: lead }).expect(200);
    await patch(`/employees/${id}`, { departmentId: sales }).expect(200);
    const changed = (await history(id)).filter((h) => h.event === 'change');
    const fields = changed.flatMap((h) => Object.keys(h.changes ?? {}));
    expect(fields).toEqual(
      expect.arrayContaining(['designationId', 'departmentId']),
    );
    const profile = (await get(`/people/profiles/${id}`).expect(200)).body;
    expect(profile.workTime).toBe('part_time');
  });

  it('records department changes made by a CSV import', async () => {
    const id = await hire();
    const stores = await named('/departments', 'Stores');
    const record = await app.get(EmployeesService).placementRecorder(context());
    await app
      .get(TenantDbService)
      .withTenantDb(context(), (db) =>
        record(db, id, { departmentId: null }, { departmentId: stores }),
      );
    expect((await history(id)).filter((h) => h.event === 'change')).toEqual([
      expect.objectContaining({
        changes: { departmentId: { from: null, to: stores } },
      }),
    ]);
  });

  it('applies a due transfer once, and a future one only when it falls due', async () => {
    const id = await hire();
    const ops = await named('/departments', 'Operations');
    const url = `/people/profiles/${id}/job-changes`;
    await post(url, { kind: 'transfer', effectiveDate: '2026-01-01' }).expect(
      400,
    );
    const pending = (
      await post(url, {
        kind: 'transfer',
        effectiveDate: '2999-01-01',
        departmentId: ops,
      }).expect(201)
    ).body;
    expect(pending.status).toBe('pending');
    const jobs = app.get(JobChangesService);
    const ctx = context();
    expect((await jobs.applyDue(ctx)).applied).toBe(0);
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    await client.query(
      `UPDATE "${tenant.schemaName}".hr_job_changes SET effective_date = '2026-01-01' WHERE id = $1`,
      [pending.id],
    );
    await client.end();
    expect((await jobs.applyDue(ctx)).applied).toBe(1);
    expect((await jobs.applyDue(ctx)).applied).toBe(0);
    const employee = (await get(`/employees/${id}`).expect(200)).body;
    expect(employee.departmentId).toBe(ops);
    expect((await history(id)).filter((h) => h.event === 'transfer')).toEqual([
      expect.objectContaining({
        changes: { departmentId: { from: null, to: ops } },
      }),
    ]);
    await auth(api().delete(`/api/v1${url}/${pending.id}`)).expect(404);
  });

  it('applies a promotion dated today at once', async () => {
    const id = await hire();
    const head = await named('/people/designations', 'Head');
    const done = (
      await post(`/people/profiles/${id}/job-changes`, {
        kind: 'promotion',
        effectiveDate: '2026-02-01',
        designationId: head,
        reason: 'Annual review',
      }).expect(201)
    ).body;
    expect(done.status).toBe('applied');
    const profile = (await get(`/people/profiles/${id}`).expect(200)).body;
    expect(profile.designation).toBe('Head');
    const entry = (await history(id)).find((h) => h.event === 'promotion');
    expect(entry?.changes?.designationId.to).toBe(head);
  });

  it('holds a replacement bank account until another person approves', async () => {
    const id = await hire();
    const url = `/people/profiles/${id}/identifiers`;
    const set = (value: string) =>
      auth(api().put(`/api/v1${url}`)).send({ kind: 'bank_account', value });
    const stored = async () =>
      (
        await app
          .get(IdentifiersService)
          .valuesOf(context(), 'bank_account', [id])
      ).get(id);
    expect((await set('111122223333').expect(200)).body.pending).toBe(false);
    expect((await set('444455556666').expect(200)).body.pending).toBe(true);
    expect((await set('777788889999').expect(200)).body.pending).toBe(true);
    expect(await stored()).toBe('111122223333');
    const view = `/people/profiles/${id}/bank-change`;
    const { change } = (await get(view).expect(200)).body as {
      change: { approvalId: string; values: unknown[] };
    };
    expect(JSON.stringify(change.values)).not.toContain('777788889999');
    const approve = `/approvals/requests/${change.approvalId}/approve`;
    await post(approve, {}).expect(403);

    const email = `checker-${tenant.slug}@e2e.test`;
    const password = 'E2eTest!2345';
    await post('/auth/users', { email, password, role: 'admin' }).expect(201);
    const other = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    // Somebody else may not add to the request, which would leave its first author free to approve it.
    await request(app.getHttpServer())
      .put(`/api/v1${url}`)
      .set('Authorization', `Bearer ${other}`)
      .send({ kind: 'bank_account', value: '999900001111' })
      .expect(409);
    await request(app.getHttpServer())
      .post(`/api/v1${approve}`)
      .set('Authorization', `Bearer ${other}`)
      .send({})
      .expect(200);
    await drainEvents(app, tenant);
    expect(await stored()).toBe('777788889999');
    expect((await get(view).expect(200)).body.change).toBeNull();
    expect((await set('777788889999').expect(200)).body.pending).toBe(false);

    // A rejection leaves the current details; the employee concerned may not decide at all.
    expect((await set('123412341234').expect(200)).body.pending).toBe(true);
    const next = (await get(view).expect(200)).body.change as {
      approvalId: string;
    };
    await request(app.getHttpServer())
      .post(`/api/v1/approvals/requests/${next.approvalId}/reject`)
      .set('Authorization', `Bearer ${other}`)
      .send({})
      .expect(200);
    await drainEvents(app, tenant);
    expect(await stored()).toBe('777788889999');

    const checkerId = (
      JSON.parse(Buffer.from(other.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await auth(api().put(`/api/v1/people/profiles/${id}/user-link`))
      .send({ userId: checkerId })
      .expect(200);
    expect((await set('555566667777').expect(200)).body.pending).toBe(true);
    const own = (await get(view).expect(200)).body.change as {
      approvalId: string;
    };
    await request(app.getHttpServer())
      .post(`/api/v1/approvals/requests/${own.approvalId}/approve`)
      .set('Authorization', `Bearer ${other}`)
      .send({})
      .expect(403);
  });

  it('keeps suspension from those who may not read it', async () => {
    const id = await hire();
    await post(`/people/profiles/${id}/suspensions`, {
      fromDate: '2026-01-01',
      reason: 'Inquiry',
    }).expect(201);
    const email = `viewer-${tenant.slug}@e2e.test`;
    const password = 'E2eTest!2345';
    await post('/auth/users', { email, password, role: 'member' }).expect(201);
    const member = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    const as = (url: string) =>
      api().get(`/api/v1${url}`).set('Authorization', `Bearer ${member}`);
    const seen = await as(`/people/profiles/${id}`).expect(200);
    expect(seen.body.status).toBe('probation');
    await as('/people/profiles?status=suspended').expect(403);
    await api()
      .post('/api/v1/people/profiles/export')
      .set('Authorization', `Bearer ${member}`)
      .send({ status: 'suspended' })
      .expect(403);
    await post('/people/profiles/export', {
      status: 'probation',
      workTime: 'part_time',
    }).expect(201);
    // Cleared so that the status test below counts only its own.
    const open = (await get(`/people/profiles/${id}/suspensions`).expect(200))
      .body as { id: string }[];
    await post(`/people/profiles/${id}/suspensions/${open[0].id}/end`, {
      toDate: '2026-02-01',
    }).expect(201);
  });

  it('works out each status and filters by it with a matching total', async () => {
    const trial = await hire({ probationEndDate: '2999-01-01' });
    const away = await hire();
    const leaving = await hire();
    const url = `/people/profiles/${away}/suspensions`;
    const open = (
      await post(url, { fromDate: '2026-01-01', reason: 'Inquiry' }).expect(201)
    ).body;
    await post(url, { fromDate: '2026-03-01', reason: 'Again' }).expect(409);
    await patch(`/people/profiles/${leaving}`, {
      leavingDate: '2999-01-01',
    }).expect(200);
    const only = async (status: string) => {
      const page = (
        await get(`/people/profiles?status=${status}&limit=100`).expect(200)
      ).body as {
        total: number;
        rows: { employeeId: string; status: string }[];
      };
      expect(page.total).toBe(page.rows.length);
      expect(page.rows.every((r) => r.status === status)).toBe(true);
      return page.rows.map((r) => r.employeeId);
    };
    expect(await only('probation')).toContain(trial);
    expect(await only('suspended')).toEqual([away]);
    expect(await only('notice')).toEqual([leaving]);
    expect(await only('confirmed')).not.toContain(away);
    await post(`${url}/${open.id}/end`, { toDate: '2026-02-01' }).expect(201);
    expect(await only('suspended')).toEqual([]);
  });
});
