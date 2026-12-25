import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { EventsService } from '../src/core/events/events.service';
import type { TenantContext } from '../src/core/tenants/tenant-context';
import { WebhooksService } from '../src/modules/notifications/webhooks.service';
import { drainEvents } from './utils/drain-events';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Outbound webhooks (e2e)', () => {
  let app: INestApplication;
  let tenant: TestTenant;
  let other: TestTenant;
  let session: string;
  let otherSession: string;
  let receiver: Server;
  let url: string;
  let answer = 200;
  const got: Array<{ body: string; headers: Record<string, unknown> }> = [];
  const queued: string[] = [];
  const before = process.env.WEBHOOK_ALLOW_PRIVATE_HOSTS;

  const api = () => request(app.getHttpServer());
  const login = async (t: TestTenant) =>
    (
      (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', t.slug)
          .send({ email: t.ownerEmail, password: t.ownerPassword })
          .expect(201)
      ).body as { accessToken: string }
    ).accessToken;
  const as = (
    token: string,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
  ) =>
    api()
      [method](`/api/v1/notifications/webhooks${path}`)
      .set('authorization', `Bearer ${token}`);

  const publish = async (type: string) => {
    await app.get(TenantDbService).withTenantDb(
      {
        tenantId: tenant.tenantId,
        schemaName: tenant.schemaName,
      } as TenantContext,
      (db) =>
        db.transaction((tx) =>
          app
            .get(EventsService)
            .publish(tx, { type, payload: { voucherId: randomUUID() } }),
        ),
    );
    await drainEvents(app, tenant);
  };
  const target = () => ({
    tenantId: tenant.tenantId,
    schemaName: tenant.schemaName,
  });

  beforeAll(async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE_HOSTS = 'true';
    receiver = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += String(chunk)));
      req.on('end', () => {
        got.push({ body, headers: req.headers });
        res.writeHead(answer, { location: 'http://169.254.169.254/' }).end();
      });
    });
    await new Promise<void>((done) => receiver.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/hook`;

    app = await createTestApp();
    jest
      .spyOn(app.get(WebhooksService), 'enqueue')
      .mockImplementation((_t, id) => {
        queued.push(id);
        return Promise.resolve();
      });
    tenant = await provisionTestTenant({
      features: ['notifications', 'tasks'],
    });
    other = await provisionTestTenant({ features: ['notifications'] });
    session = await login(tenant);
    otherSession = await login(other);
  });

  afterAll(async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE_HOSTS = before;
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
    await new Promise((done) => receiver.close(done));
  });

  it('accepts only listed events and never shows the secret again', async () => {
    await as(session, 'post', '')
      .send({ url, events: ['payroll.run.approved'] })
      .expect(400);
    const made = (
      await as(session, 'post', '')
        .send({ url, events: ['accounting.voucher.posted'] })
        .expect(201)
    ).body as { id: string; secret: string };
    const listed = await as(session, 'get', '').expect(200);
    expect(JSON.stringify(listed.body)).not.toContain(made.secret);

    await publish('accounting.voucher.reversed');
    expect(queued).toHaveLength(0);
    await publish('accounting.voucher.posted');
    expect(queued).toHaveLength(1);

    await app.get(WebhooksService).deliver(target(), queued[0], false);
    const [sent] = got.splice(0);
    const [, at, mac] = /^t=(\d+),v1=([0-9a-f]+)$/.exec(
      String(sent.headers['x-webhook-signature']),
    )!;
    expect(mac).toBe(
      createHmac('sha256', made.secret)
        .update(`${at}.${sent.body}`)
        .digest('hex'),
    );
    expect(JSON.parse(sent.body)).toMatchObject({
      type: 'accounting.voucher.posted',
    });

    // Another company sees neither the subscription nor its deliveries.
    expect((await as(otherSession, 'get', '').expect(200)).body).toEqual([]);
    expect(
      (await as(otherSession, 'get', `/${made.id}/deliveries`).expect(200))
        .body,
    ).toEqual([]);
    await as(otherSession, 'post', `/deliveries/${queued[0]}/resend`).expect(
      404,
    );
    await as(otherSession, 'delete', `/${made.id}`).expect(404);
  });

  it('retries, records the reason and does not follow a redirect', async () => {
    const [hook] = (await as(session, 'get', '').expect(200)).body as Array<{
      id: string;
    }>;
    queued.length = 0;
    answer = 302;
    await publish('accounting.voucher.posted');
    await expect(
      app.get(WebhooksService).deliver(target(), queued[0], false),
    ).rejects.toThrow('status 302');
    const rows = (
      await as(session, 'get', `/${hook.id}/deliveries`).expect(200)
    ).body as Array<{ id: string; status: string; attempts: number }>;
    expect(rows.find((r) => r.id === queued[0])).toMatchObject({
      status: 'pending',
      attempts: 1,
    });

    answer = 200;
    await as(session, 'post', `/deliveries/${queued[0]}/resend`).expect(201);
    answer = 200;
    await app.get(WebhooksService).deliver(target(), queued[0], true);
    const after = (
      await as(session, 'get', `/${hook.id}/deliveries`).expect(200)
    ).body as Array<{ id: string; status: string }>;
    expect(after.find((r) => r.id === queued[0])?.status).toBe('delivered');
  });

  it('switches a webhook off after too many failures in a row', async () => {
    queued.length = 0;
    answer = 500;
    await publish('accounting.voucher.posted');
    // The default of WEBHOOK_DISABLE_AFTER.
    for (let i = 0; i < 10; i++)
      await expect(
        app.get(WebhooksService).deliver(target(), queued[0], true),
      ).rejects.toThrow('status 500');
    const [hook] = (await as(session, 'get', '').expect(200)).body as Array<{
      enabled: boolean;
      failures: number;
    }>;
    expect(hook).toMatchObject({ enabled: false, failures: 10 });
    queued.length = 0;
    await publish('accounting.voucher.posted');
    expect(queued).toHaveLength(0);
  });

  it('is closed to API keys', async () => {
    const { key } = (
      await api()
        .post('/api/v1/api-keys')
        .set('authorization', `Bearer ${session}`)
        .send({ name: 'k', permissions: ['tenant:settings:read'] })
        .expect(201)
    ).body as { key: string };
    await as(key, 'get', '').expect(403);
  });

  it('delivers task events as ids, without titles', async () => {
    await as(session, 'post', '')
      .send({ url, events: ['tasks.task.created', 'tasks.task.updated'] })
      .expect(201);
    queued.length = 0;
    const tasks = (path: string) =>
      api()
        .post(`/api/v1/tasks${path}`)
        .set('authorization', `Bearer ${session}`);
    const project = (
      await tasks('/projects').send({ name: 'Hooks', code: 'HK' }).expect(201)
    ).body as { id: string };
    await tasks('')
      .send({ projectId: project.id, title: 'A private matter' })
      .expect(201);
    await drainEvents(app, tenant);
    expect(queued).toHaveLength(1);
    answer = 200;
    await app.get(WebhooksService).deliver(target(), queued[0], true);
    const sent = got[got.length - 1].body;
    expect(sent).toContain('tasks.task.created');
    expect(sent).not.toContain('A private matter');
  });
});
