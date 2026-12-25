import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('HR organisation (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner: string;
  let limited: string;
  let n = 0;
  let north: string;
  let south: string;
  let inNorth: string;
  let inSouth: string;

  const api = () => request(app.getHttpServer());
  const send = (
    token: string,
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    url: string,
    body?: object,
  ) =>
    api()
      [method](`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const made = async (url: string, body: object) =>
    (await send(owner, 'post', url, body).expect(201)).body.id as string;
  const hire = async (profile: object, employee: object = {}) => {
    const id = await made('/employees', {
      name: `Staff ${++n}`,
      phone: `+9195000000${10 + n}`,
      email: `staff${n}-${tenant.slug}@example.com`,
      ...employee,
    });
    await made('/people/profiles', {
      employeeId: id,
      joiningDate: '2025-01-06',
      ...profile,
    });
    return id;
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['people', 'employees', 'departments', 'accounting'],
    });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    north = await made('/org/branches', { code: 'NTH', name: 'North' });
    south = await made('/org/branches', { code: 'STH', name: 'South' });
    inNorth = await hire({ branchId: north });
    inSouth = await hire({ branchId: south }, { managerId: inNorth });

    // HR for the north branch only: administrators of the organisation are never limited.
    await send(owner, 'post', '/tenants/roles', {
      key: 'area-hr',
      name: 'Area HR',
      permissions: [
        'people:*',
        'modules:*',
        'org:branches:read',
        'tenant:members:read',
      ],
    }).expect(201);
    const email = `north-${tenant.slug}@e2e.test`;
    const password = 'E2eTest!2345';
    await send(owner, 'post', '/auth/users', {
      email,
      password,
      role: 'member',
    }).expect(201);
    const subject = (token: string) =>
      (
        JSON.parse(
          Buffer.from(token.split('.')[1], 'base64url').toString(),
        ) as {
          sub: string;
        }
      ).sub;
    const userId = subject(await login(email, password));
    await send(owner, 'patch', `/tenants/members/${userId}/role`, {
      roleKey: 'area-hr',
    }).expect(200);
    limited = await login(email, password);
    await send(owner, 'put', `/org/users/${userId}/branches`, {
      branchIds: [north],
    }).expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('keeps job roles, business units and cost centres on the profile', async () => {
    const jobRoleId = await made('/people/job-roles', { name: 'Fitter' });
    const businessUnitId = await made('/people/business-units', {
      name: 'Retail',
    });
    const costCentreId = await made('/accounting/cost-centres', {
      code: 'CC1',
      name: 'Workshop',
    });
    await send(owner, 'patch', `/people/profiles/${inNorth}`, {
      jobRoleId,
      businessUnitId,
      costCentreId,
    }).expect(200);
    await send(owner, 'patch', `/people/profiles/${inNorth}`, {
      costCentreId: north,
    }).expect(400);
    const changes = (
      await send(owner, 'get', `/people/profiles/${inNorth}/history`).expect(
        200,
      )
    ).body.find((h: { event: string }) => h.event === 'change').changes;
    expect(Object.keys(changes)).toEqual(
      expect.arrayContaining(['jobRoleId', 'businessUnitId', 'costCentreId']),
    );
  });

  it('charts reporting lines and counts heads', async () => {
    const chart = (await send(owner, 'get', '/people/org-chart').expect(200))
      .body as { id: string; depth: number }[];
    expect(chart.find((r) => r.id === inNorth)?.depth).toBe(0);
    expect(chart.find((r) => r.id === inSouth)?.depth).toBe(1);
    const count = (
      await send(owner, 'get', '/people/headcount?months=3').expect(200)
    ).body;
    expect(count.total).toBe(2);
    expect(count.monthly).toHaveLength(3);
    expect(count.companyId).toEqual([{ id: 'main', count: 2 }]);
  });

  it('keeps a team, one open membership a person', async () => {
    const id = await made('/people/teams', {
      name: 'Night crew',
      leadEmployeeId: inNorth,
    });
    const url = `/people/teams/${id}/members`;
    const member = await made(url, {
      employeeId: inSouth,
      fromDate: '2026-01-01',
    });
    await send(owner, 'post', url, {
      employeeId: inSouth,
      fromDate: '2026-02-01',
    }).expect(409);
    await send(limited, 'post', `${url}/${member}/end`, {
      toDate: '2026-03-01',
    }).expect(404);
    await send(owner, 'post', `${url}/${member}/end`, {
      toDate: '2025-12-31',
    }).expect(400);
    await send(owner, 'post', `${url}/${member}/end`, {
      toDate: '2026-03-01',
    }).expect(201);
    // The limited administrator does not see the southern member.
    expect((await send(limited, 'get', url).expect(200)).body).toEqual([]);
  });

  it('shows a branch-limited administrator only their branch', async () => {
    const list = (await send(limited, 'get', '/people/profiles').expect(200))
      .body as { total: number; rows: { employeeId: string }[] };
    expect(list.rows.map((r) => r.employeeId)).toEqual([inNorth]);
    expect(list.total).toBe(1);
    const staff = (await send(limited, 'get', '/employees').expect(200)).body;
    expect(staff.total).toBe(1);
    const chart = (await send(limited, 'get', '/people/org-chart').expect(200))
      .body;
    expect(chart).toHaveLength(1);
    expect(
      (await send(limited, 'get', '/people/headcount').expect(200)).body.total,
    ).toBe(1);
    await send(limited, 'get', `/people/profiles/${inNorth}`).expect(200);
    for (const path of [
      '',
      '/identifiers',
      '/history',
      '/stints',
      '/payroll-status',
      '/bank-change',
      '/personal',
      '/documents',
      '/background',
      '/notes',
      '/job-changes',
      '/suspensions',
      '/user-link',
    ])
      await send(limited, 'get', `/people/profiles/${inSouth}${path}`).expect(
        404,
      );
    await send(limited, 'get', `/employees/${inSouth}`).expect(404);
    await send(limited, 'patch', `/employees/${inSouth}`, {
      name: 'Changed',
    }).expect(404);
    await send(limited, 'delete', `/employees/${inSouth}`).expect(404);
    // Nobody is moved out of scope, and imports cover the whole company.
    await send(limited, 'patch', `/people/profiles/${inNorth}`, {
      branchId: south,
    }).expect(403);
    await send(limited, 'post', `/people/profiles/${inNorth}/job-changes`, {
      kind: 'transfer',
      effectiveDate: '2026-02-01',
      branchId: south,
    }).expect(403);
    await send(limited, 'post', '/people/profiles/import', {
      csv: 'Email,Joining Date',
    }).expect(403);
    await send(limited, 'post', '/employees/import', {
      csv: 'name,phone,email',
    }).expect(403);
    const all = await send(owner, 'post', '/people/profiles/export', {}).expect(
      201,
    );
    await send(limited, 'get', `/people/jobs/${all.body.jobId}`).expect(404);
  });

  it('filters by branch, including nobody in one', async () => {
    const only = async (query: string) =>
      (await send(owner, 'get', `/people/profiles?${query}`).expect(200)).body
        .total as number;
    expect(await only(`branch=${south}`)).toBe(1);
    await send(owner, 'post', '/people/profiles/export', {
      branch: south,
      company: 'main',
    }).expect(201);
    expect(await only('branch=none')).toBe(0);
    expect(await only('company=main')).toBe(2);
  });
});
