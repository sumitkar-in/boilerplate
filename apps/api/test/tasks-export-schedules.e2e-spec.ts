import type { TaskExportSchedule } from '@boilerplate/contracts';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantClock } from '../src/core/tenants/tenant-clock';
import { TaskExportSchedulesService } from '../src/modules/tasks/task-export-schedules.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';
import { TaskExportFiles } from '../src/modules/tasks/task-export-files';

describe('Scheduled task exports (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let owner = '';
  let member = '';

  const server = () => request(app.getHttpServer());
  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    url: string,
    as = owner,
  ) =>
    server()
      [method](`/api/v1/tasks${url}`)
      .set('Authorization', `Bearer ${as}`);
  const login = async (email: string, password: string) =>
    (
      await server()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const mine = async (as = owner) =>
    (await http('get', '/export-schedules', as).expect(200))
      .body as TaskExportSchedule[];
  const sweep = async () =>
    app
      .get(TaskExportSchedulesService)
      .runDue(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        await app.get(TenantClock).today({ tenantId: tenant.tenantId }),
      );

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    owner = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `m-${tenant.slug}@e2e.test`;
    await server()
      .post('/api/v1/auth/users')
      .set('Authorization', `Bearer ${owner}`)
      .send({ email, password: 'MemberPass123!', role: 'member' })
      .expect(201);
    member = await login(email, 'MemberPass123!');
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('makes each due export once, for its owner only, within their access', async () => {
    const projectId = (
      await http('post', '/projects')
        .send({ name: 'Exports', code: 'EX' })
        .expect(201)
    ).body.id as string;
    await http('post', '')
      .send({ projectId, title: 'in the file' })
      .expect(201);
    await http('post', '/export-schedules')
      .send({ format: 'csv', frequency: 'yearly' })
      .expect(400);
    await http('post', '/export-schedules')
      .send({ projectId, format: 'csv', frequency: 'daily' })
      .expect(201);
    await http('post', '/export-schedules', member)
      .send({ projectId, format: 'json', frequency: 'weekly' })
      .expect(201);
    // The project closes to the member before their file is made.
    await http('patch', `/projects/${projectId}`)
      .send({ visibility: 'private' })
      .expect(200);
    await sweep();
    await sweep();

    const [schedule] = await mine();
    expect(schedule.runs).toHaveLength(1);
    expect(schedule.runs[0]).toMatchObject({ rowCount: 1, error: null });
    const path = `/export-runs/${schedule.runs[0].id}/download`;
    const file = await http('get', path).expect(200);
    expect(file.text).toContain('in the file');
    await http('get', path, member).expect(404);

    const [theirs] = await mine(member);
    expect(theirs.runs).toHaveLength(1);
    expect(theirs.runs[0].error).toBeTruthy();
    await http(
      'get',
      `/export-runs/${theirs.runs[0].id}/download`,
      member,
    ).expect(404);
    await http('delete', `/export-schedules/${schedule.id}`, member).expect(
      404,
    );
    await http('delete', `/export-schedules/${schedule.id}`).expect(200);
    expect(await mine()).toEqual([]);
  });

  it('records a failed run and still makes the others', async () => {
    for (const format of ['csv', 'json'])
      await http('post', '/export-schedules')
        .send({ format, frequency: 'daily' })
        .expect(201);
    const build = jest
      .spyOn(app.get(TaskExportFiles), 'build')
      .mockRejectedValueOnce(new Error('disk full'));
    await sweep();
    build.mockRestore();
    const runs = (await mine()).flatMap((s) => s.runs);
    expect(runs.map((r) => r.error).sort()).toEqual([
      'The file could not be made',
      null,
    ]);
  });
});
