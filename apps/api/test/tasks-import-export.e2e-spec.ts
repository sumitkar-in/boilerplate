import { TaskExportFiles } from '../src/modules/tasks/task-export-files';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { StorageService } from '../src/core/storage/storage.service';
import { TaskCsvProcessor } from '../src/modules/tasks/jobs/task-csv.processor';
import { TASK_CSV_QUEUE } from '../src/modules/tasks/jobs/task-csv.types';
import { TaskPeopleService } from '../src/modules/tasks/task-people.service';
import { TasksService } from '../src/modules/tasks/tasks.service';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';
import { createTestApp } from './utils/test-app';

describe('Task import and export (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token = '';
  let projectId = '';

  const http = (method: 'get' | 'post', url: string) =>
    request(app.getHttpServer())
      [method](`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`);

  /** Runs the queued job here, as the worker would. */
  const run = async (jobId: string) => {
    const queue = app.get<Queue>(getQueueToken(TASK_CSV_QUEUE));
    const job = (await queue.getJob(jobId)) as Job;
    const processor = new TaskCsvProcessor(
      app.get(TenantDbService),
      app.get(TasksService),
      app.get(TaskPeopleService),
      app.get(TaskExportFiles),
    );
    return (await processor.process(job)) as {
      key: string;
      created: number;
      skipped: number;
      errors: Array<{ line: number; message: string }>;
    };
  };

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['tasks'] });
    token = (
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken as string;
    projectId = (
      await http('post', '/tasks/projects')
        .send({ name: 'Move', code: 'MV' })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('imports JSON row by row and exports it again', async () => {
    const tasks = [
      {
        title: 'From JSON',
        priority: 'high',
        labels: ['a', 'b'],
        storyPoints: 3,
        dueDate: '2026-03-01',
      },
      { title: '' },
    ];
    const queued = await http('post', '/tasks/import')
      .send({ projectId, csv: JSON.stringify(tasks) })
      .expect(201);
    const result = await run(queued.body.jobId);
    expect(result).toMatchObject({ created: 1, skipped: 1 });
    expect(result.errors[0]).toMatchObject({ line: 2 });
    expect(result.errors[0].message).toContain('Title');

    const exported = await http(
      'post',
      `/tasks/export?projectId=${projectId}&format=json`,
    ).expect(201);
    const { key } = await run(exported.body.jobId);
    expect(key).toMatch(/\.json$/);
    const file = await app.get(StorageService).getFileBuffer(key);
    expect(JSON.parse(file.buffer.toString('utf8'))).toEqual([
      expect.objectContaining({
        title: 'From JSON',
        priority: 'high',
        labels: ['a', 'b'],
        storyPoints: 3,
        dueDate: '2026-03-01',
      }),
    ]);
    await http('post', '/tasks/export?format=xml').expect(400);
  });

  it('still imports CSV', async () => {
    const queued = await http('post', '/tasks/import')
      .send({ projectId, csv: 'Title,Priority\nFrom CSV,low' })
      .expect(201);
    expect(await run(queued.body.jobId)).toMatchObject({ created: 1 });
  });

  it('makes no row twice when the queue runs a job again', async () => {
    const queued = await http('post', '/tasks/import')
      .send({ projectId, csv: 'Title\nAgain one\nAgain two' })
      .expect(201);
    for (let i = 0; i < 2; i += 1)
      expect(await run(queued.body.jobId)).toMatchObject({
        created: 2,
        skipped: 0,
      });
    const found = await http('get', '/tasks?search=Again&limit=50').expect(200);
    expect(found.body.total).toBe(2);
  });
});
