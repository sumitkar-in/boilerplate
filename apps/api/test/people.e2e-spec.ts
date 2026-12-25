import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('People (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let n = 0;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);
  const employee = async () =>
    (
      await post('/employees', {
        name: `Person ${++n}`,
        phone: `+9198000000${10 + n}`,
        email: `person${n}@example.com`,
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['people', 'employees'] });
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

  it('keeps qualifications, earlier jobs and notes', async () => {
    const e = await employee();
    const base = `/people/profiles/${e}`;
    const del = (url: string) => auth(api().delete(`/api/v1${url}`));
    const q = await post(`${base}/qualifications`, {
      qualification: 'B.Com',
      institution: 'Pune University',
      completedYear: 2018,
    }).expect(201);
    await post(`${base}/experience`, {
      employer: 'Acme',
      title: 'Clerk',
      fromDate: '2020-01-01',
      toDate: '2019-01-01',
    }).expect(400);
    await post(`${base}/experience`, {
      employer: 'Acme',
      title: 'Clerk',
      fromDate: '2019-01-01',
    }).expect(201);
    await post(`${base}/notes`, { note: 'Prefers the early shift' }).expect(
      201,
    );
    const background = (await get(`${base}/background`).expect(200)).body;
    expect(background.qualifications).toHaveLength(1);
    expect(background.experience).toHaveLength(1);
    expect(background).not.toHaveProperty('notes');
    expect((await get(`${base}/notes`).expect(200)).body).toHaveLength(1);
    await del(`${base}/qualifications/${q.body.id}`).expect(200);
    await del(`${base}/qualifications/${q.body.id}`).expect(404);
    // Records about an employee stop the employee from being deleted.
    await del(`/employees/${e}`).expect(409);
  });

  it('gives each profile the next gapless code and a join entry', async () => {
    const a = await employee();
    const b = await employee();
    const pa = (
      await post('/people/profiles', {
        employeeId: a,
        joiningDate: '2026-01-05',
      }).expect(201)
    ).body;
    const pb = (
      await post('/people/profiles', {
        employeeId: b,
        joiningDate: '2026-02-01',
      }).expect(201)
    ).body;
    expect(pa.employeeCode).toBe('EMP-0001');
    expect(pb.employeeCode).toBe('EMP-0002');
    await post('/people/profiles', {
      employeeId: a,
      joiningDate: '2026-01-05',
    }).expect(409);
    const history = (await get(`/people/profiles/${a}/history`).expect(200))
      .body;
    expect(history[0].event).toBe('join');
  });

  it('refuses a future joining date', async () => {
    const e = await employee();
    await post('/people/profiles', {
      employeeId: e,
      joiningDate: '2999-01-01',
    }).expect(400);
  });

  it('a leaving date makes the employee inactive and clearing it reactivates', async () => {
    const e = await employee();
    await post('/people/profiles', {
      employeeId: e,
      joiningDate: '2026-01-05',
    }).expect(201);
    await patch(`/people/profiles/${e}`, { leavingDate: '2026-01-05' }).expect(
      400,
    );
    const left = (
      await patch(`/people/profiles/${e}`, {
        leavingDate: '2026-03-31',
      }).expect(200)
    ).body;
    expect(left.isActive).toBe(false);
    const back = (
      await patch(`/people/profiles/${e}`, { leavingDate: null }).expect(200)
    ).body;
    expect(back.isActive).toBe(true);
    const events = (
      await get(`/people/profiles/${e}/history`).expect(200)
    ).body.map((h: { event: string }) => h.event);
    expect(events).toContain('leave');
  });

  it('filters the list by status', async () => {
    const left = (await get('/people/profiles?status=left').expect(200)).body;
    expect(
      left.rows.every((r: { leavingDate: string | null }) => r.leavingDate),
    ).toBe(true);
    const active = (await get('/people/profiles?status=active').expect(200))
      .body;
    expect(active.rows.length).toBeGreaterThan(0);
  });

  it('takes a universal account number of twelve digits only', async () => {
    const [someone] = (await get('/employees?limit=1').expect(200)).body
      .rows as Array<{
      id: string;
    }>;
    await put(`/people/profiles/${someone.id}/identifiers`, {
      kind: 'uan',
      value: '12345',
    }).expect(400);
    await put(`/people/profiles/${someone.id}/identifiers`, {
      kind: 'uan',
      value: '1009 0000 0001',
    }).expect(200);
  });

  it('stores identifiers normalised, shows them masked and warns on a duplicate tax id', async () => {
    const a = await employee();
    const b = await employee();
    const r = (
      await put(`/people/profiles/${a}/identifiers`, {
        kind: 'tax_id',
        value: ' abcde1234f ',
      }).expect(200)
    ).body;
    expect(r.value).toBe('******234F');
    const shown = (await get(`/people/profiles/${a}/identifiers`).expect(200))
      .body;
    expect(shown[0].value).toBe('******234F');
    await put(`/people/profiles/${a}/identifiers`, {
      kind: 'tax_id',
      value: '123',
    }).expect(400);
    const dup = (
      await put(`/people/profiles/${b}/identifiers`, {
        kind: 'tax_id',
        value: 'ABCDE1234F',
      }).expect(200)
    ).body;
    expect(dup.warnings[0].code).toBe('HR_DUPLICATE_TAX_ID');
  });

  it('keeps an append-only payroll-status history', async () => {
    const e = await employee();
    await post(`/people/profiles/${e}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-01',
    }).expect(201);
    await post(`/people/profiles/${e}/payroll-status`, {
      status: 'non_payroll',
      effectiveMonth: '2026-06',
    }).expect(201);
    await post(`/people/profiles/${e}/payroll-status`, {
      status: 'payroll',
      effectiveMonth: '2026-06',
    }).expect(409);
    const h = (await get(`/people/profiles/${e}/payroll-status`).expect(200))
      .body;
    expect(h).toHaveLength(2);
  });

  it('serves dated rules and a settings row', async () => {
    const rules = (await get('/people/rules').expect(200)).body;
    expect(
      rules.some(
        (r: { key: string; verified: boolean }) =>
          r.key === 'tax_id' && !r.verified,
      ),
    ).toBe(true);
    await put('/people/settings', { codePrefix: 'E-', codePadding: 3 }).expect(
      200,
    );
  });

  it('supports several stints under one profile and code', async () => {
    const e = await employee();
    const first = (
      await post('/people/profiles', {
        employeeId: e,
        joiningDate: '2025-01-10',
        probationEndDate: '2025-04-10',
      }).expect(201)
    ).body;
    await post(`/people/profiles/${e}/rejoin`, {
      joiningDate: '2025-09-15',
    }).expect(400);
    await patch(`/people/profiles/${e}`, {
      leavingDate: '2025-06-30',
      leaveReason: 'Resigned',
    }).expect(200);
    await post(`/people/profiles/${e}/rejoin`, {
      joiningDate: '2025-06-30',
    }).expect(400);
    const back = (
      await post(`/people/profiles/${e}/rejoin`, {
        joiningDate: '2025-09-15',
      }).expect(201)
    ).body;
    expect(back.employeeCode).toBe(first.employeeCode);
    expect(back.isActive).toBe(true);
    expect(back.leavingDate).toBeNull();
    expect(back.confirmationDate).toBeNull();
    expect(back.probationEndDate).toBeNull();
    await post(`/people/profiles/${e}/rejoin`, {
      joiningDate: '2025-10-01',
    }).expect(400);
    await patch(`/people/profiles/${e}`, { leavingDate: '2026-03-31' }).expect(
      200,
    );
    await post(`/people/profiles/${e}/rejoin`, {
      joiningDate: '2026-05-01',
    }).expect(201);
    const stints = (await get(`/people/profiles/${e}/stints`).expect(200)).body;
    expect(stints).toHaveLength(3);
    expect(stints[0].leftOn).toBe('2025-06-30');
    expect(stints[0].leaveReason).toBe('Resigned');
    expect(stints[2].leftOn).toBeNull();
    const events = (
      await get(`/people/profiles/${e}/history`).expect(200)
    ).body.map((h: { event: string }) => h.event);
    expect(events.filter((x: string) => x === 'rehire')).toHaveLength(2);
  });
});

describe('People designations and grades (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const send = (
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['employees', 'people'] });
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = res.body.accessToken;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('assigns masters to a profile and refuses a retired or duplicate one', async () => {
    const designation = await send('post', '/people/designations', {
      name: 'Engineer',
    }).expect(201);
    await send('post', '/people/designations', { name: 'engineer' }).expect(
      409,
    );
    const grade = await send('post', '/people/grades', {
      name: 'L1',
      level: 1,
    }).expect(201);
    const employee = await send('post', '/employees', {
      name: 'Grace',
      phone: '+15550009999',
      email: `grace-${tenant.slug}@e2e.test`,
    }).expect(201);

    const profile = await send('post', '/people/profiles', {
      employeeId: employee.body.id,
      joiningDate: '2025-01-01',
      designationId: designation.body.id,
      gradeId: grade.body.id,
    }).expect(201);
    expect(profile.body).toMatchObject({
      designation: 'Engineer',
      gradeId: grade.body.id,
    });

    expect(profile.body.probationEndDate).toBe('2025-07-01');
    const confirm = `/people/profiles/${employee.body.id}/confirm`;
    await send('post', confirm, { confirmationDate: '2024-12-31' }).expect(400);
    await send('post', confirm, { confirmationDate: '2025-07-01' }).expect(201);
    await send('post', confirm, { confirmationDate: '2025-07-02' }).expect(409);

    await send('patch', `/people/grades/${grade.body.id}`, {
      isActive: false,
    }).expect(200);
    await send('patch', `/people/profiles/${employee.body.id}`, {
      gradeId: grade.body.id,
    }).expect(400);
    const base = `/people/profiles/${employee.body.id}/personal`;
    const put = (path: string, body: object) =>
      request(app.getHttpServer())
        .put(`/api/v1${base}${path}`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
    await put('', { dateOfBirth: '2999-01-01' }).expect(400);
    await put('', { dateOfBirth: '1990-05-01', gender: 'female' }).expect(200);
    const address = {
      kind: 'current',
      line1: '1 Road',
      city: 'Pune',
      country: 'IN',
    };
    await put('/address', address).expect(200);
    await put('/address', { ...address, city: 'Mumbai' }).expect(200);
    await send('post', `${base}/relations`, {
      name: 'Kin',
      relationship: 'parent',
      isEmergencyContact: true,
    }).expect(400);
    await send('post', `${base}/relations`, {
      name: 'Kin',
      relationship: 'parent',
      phone: '+15550001234',
      isEmergencyContact: true,
    }).expect(201);
    const personal = await send('get', base).expect(200);
    expect(personal.body.addresses).toHaveLength(1);
    expect(personal.body.addresses[0].city).toBe('Mumbai');
    expect(personal.body.relations).toHaveLength(1);

    const docs = `/api/v1/people/profiles/${employee.body.id}/documents`;
    const upload = (bytes: string, type: string) =>
      request(app.getHttpServer())
        .post(docs)
        .set('Authorization', `Bearer ${token}`)
        .field('category', 'identity')
        .field('title', 'Passport')
        .field('expiresOn', '2027-01-01')
        .attach('file', Buffer.from(bytes), {
          filename: 'passport.pdf',
          contentType: type,
        });
    await upload('<html>', 'application/pdf').expect(400);
    const saved = await upload('%PDF-1.7 test', 'application/pdf').expect(201);
    expect(saved.body.storageKey).toBeUndefined();
    await send('get', '/people/documents/expiring?by=2026-12-31').expect(
      200,
      [],
    );
    const due = await send(
      'get',
      '/people/documents/expiring?by=2027-01-01',
    ).expect(200);
    expect(due.body).toHaveLength(1);
    await request(app.getHttpServer())
      .get(`${docs}/${saved.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect('Content-Disposition', /attachment/);
    await request(app.getHttpServer())
      .delete(`${docs}/${saved.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const list = await send('get', '/people/designations').expect(200);
    expect(list.body.total).toBe(1);
  });
});
