import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CrmSyncService } from '../src/modules/retail/crm-sync.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

const TOKEN = 'pat-test-0000000000000000000000';

describe('Retail: customers sent to HubSpot (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let calls: Array<{ auth: string; emails: string[] }>;
  let answer: number;
  let refuse: string;

  const as = (r: request.Test, t = tenant, tk = token) =>
    r.set('x-tenant-id', t.slug).set('Authorization', `Bearer ${tk}`);
  const api = () => request(app.getHttpServer());
  const post = (url: string, body: object) =>
    as(api().post(`/api/v1${url}`)).send(body);
  const status = async (t = tenant, tk = token) =>
    (await as(api().get('/api/v1/retail/crm-sync'), t, tk).expect(200)).body;
  const save = (body: object) =>
    as(api().put('/api/v1/retail/crm-sync')).send(body);
  const run = (t = tenant) =>
    app.get(CrmSyncService).run({
      tenantId: t.tenantId,
      tenantSlug: t.slug,
      schemaName: t.schemaName,
    });
  const customer = (code: string, more: object) =>
    post('/accounting/parties', {
      code,
      name: code,
      kind: 'customer',
      ...more,
    }).expect(201);
  const login = async (t: TestTenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', t.slug)
        .send({ email: t.ownerEmail, password: t.ownerPassword })
        .expect(201)
    ).body.accessToken as string;

  beforeAll(async () => {
    // No look-back, so that "only what changed" can be told exactly.
    process.env.HUBSPOT_SYNC_OVERLAP_SECONDS = '0';
    app = await createTestApp();
    const features = ['accounting', 'inventory', 'retail'];
    tenant = await provisionTestTenant({ features });
    other = await provisionTestTenant({ features });
    token = await login(tenant);
    otherToken = await login(other);
    await post('/accounting/chart/seed-default', {}).expect(201);
    await customer('C1', { email: 'one@buyer.test', phone: '99' });
    await customer('C2', {});
    await post('/accounting/parties', {
      code: 'V1',
      name: 'V1',
      kind: 'vendor',
      email: 'vendor@supplier.test',
    }).expect(201);
  });

  beforeEach(() => {
    calls = [];
    answer = 200;
    refuse = '';
    jest.spyOn(global, 'fetch').mockImplementation((_url, init) => {
      const body = JSON.parse(init!.body as string) as {
        inputs: Array<{ id: string }>;
      };
      calls.push({
        auth: (init!.headers as Record<string, string>).authorization,
        emails: body.inputs.map((i) => i.id),
      });
      const bad = body.inputs.some((i) => i.id === refuse);
      return Promise.resolve(
        new Response('{}', { status: bad ? 400 : answer }),
      );
    });
  });
  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    delete process.env.HUBSPOT_SYNC_OVERLAP_SECONDS;
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('sends nothing until connected, and never returns the token', async () => {
    expect(await run()).toBe(0);
    await save({ isActive: true }).expect(400);
    await save({ token: 'short' }).expect(400);
    const saved = await save({ token: TOKEN }).expect(200);
    expect(JSON.stringify(saved.body)).not.toContain(TOKEN);
    expect(calls).toEqual([]);
  });

  it('sends customers with an email, then only what changed', async () => {
    expect(await run()).toBe(1);
    expect(calls).toEqual([
      { auth: `Bearer ${TOKEN}`, emails: ['one@buyer.test'] },
    ]);
    calls = [];
    expect(await run()).toBe(0);
    await customer('C3', { email: 'three@buyer.test' });
    expect(await run()).toBe(1);
    expect(calls[0].emails).toEqual(['three@buyer.test']);
  });

  it('records a failed call and sends the same customers again', async () => {
    await customer('C4', { email: 'four@buyer.test' });
    answer = 429;
    await run();
    expect((await status()).lastError).toBe('HubSpot answered 429');
    answer = 200;
    calls = [];
    expect(await run()).toBe(1);
    expect((await status()).lastError).toBeNull();
  });

  it('skips the customer HubSpot refuses and sends the others', async () => {
    const bad = (await customer('C5', { email: 'bad@buyer.test' })).body
      .id as string;
    await customer('C6', { email: 'six@buyer.test' });
    refuse = 'bad@buyer.test';
    expect(await run()).toBe(1);
    const { lastError } = await status();
    expect(lastError).toContain(bad);
    expect(lastError).not.toContain('bad@buyer.test');
    // The others are done with; only a change sends the refused one again.
    refuse = '';
    expect(await run()).toBe(0);
  });

  it('keeps each tenant to its own connection', async () => {
    expect((await status(other, otherToken)).connected).toBe(false);
    expect(await run(other)).toBe(0);
    expect(calls).toEqual([]);
    await as(
      api().post('/api/v1/retail/crm-sync/run'),
      other,
      otherToken,
    ).expect(404);
  });

  it('stops when switched off', async () => {
    await save({ isActive: false }).expect(200);
    expect(await run()).toBe(0);
    await post('/retail/crm-sync/run', {}).expect(404);
  });
});
