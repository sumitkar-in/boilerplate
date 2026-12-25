import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting voucher drafts (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let other: TestTenant;
  let token: string;
  let otherToken: string;
  let typeId: string;
  let salesTypeId: string;
  let debit: string;
  let credit: string;
  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({
    get: (url: string) =>
      api().get(`/api/v1${url}`).set('Authorization', `Bearer ${t}`),
    post: (url: string, body: object = {}) =>
      api()
        .post(`/api/v1${url}`)
        .set('Authorization', `Bearer ${t}`)
        .send(body),
    put: (url: string, body: object) =>
      api().put(`/api/v1${url}`).set('Authorization', `Bearer ${t}`).send(body),
  });
  const login = async (who: TestTenant) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', who.slug)
        .send({ email: who.ownerEmail, password: who.ownerPassword })
        .expect(201)
    ).body.accessToken as string;

  const body = (over: Record<string, unknown> = {}, minor = '10000') => ({
    voucherTypeId: typeId,
    voucherDate: '2026-06-01',
    currency: 'INR',
    narration: 'draft',
    lines: [
      { ledgerId: debit, side: 'debit', minor },
      { ledgerId: credit, side: 'credit', minor },
    ],
    ...over,
  });
  const create = async (over: Record<string, unknown> = {}) =>
    (await as(token).post('/accounting/voucher-drafts', body(over)).expect(201))
      .body as { id: string };
  const voucherCount = async () =>
    (await as(token).get('/accounting/vouchers').expect(200)).body
      .total as number;

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    other = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant);
    otherToken = await login(other);
    const me = as(token);
    await me.post('/accounting/chart/seed-default').expect(201);
    await me.post('/accounting/voucher-types/seed-default').expect(201);
    await me
      .put('/accounting/settings/base-currency', { currency: 'INR' })
      .expect(200);
    const types = (await me.get('/accounting/voucher-types?limit=50')).body
      .rows as Array<{ id: string; code: string }>;
    typeId = types.find((t) => t.code === 'JV')!.id;
    salesTypeId = types.find((t) => t.code === 'SI')!.id;
    const ledgers = (await me.get('/accounting/ledgers?search=SYS-&limit=50'))
      .body.rows as Array<{ id: string; code: string }>;
    debit = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    credit = ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await teardownTestTenant(other);
    await app.close();
  });

  it('saves a draft without touching the books, then posts it once', async () => {
    const before = await voucherCount();
    const draft = await create();
    expect(await voucherCount()).toBe(before);

    const first = await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
    expect(first.body).toMatchObject({ status: 'posted', totalMinor: '10000' });
    const again = await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
    expect(again.body.voucherId).toBe(first.body.voucherId);
    expect(await voucherCount()).toBe(before + 1);
    const voucher = await as(token)
      .get(`/accounting/vouchers/${first.body.voucherId}`)
      .expect(200);
    expect(voucher.body).toMatchObject({
      sourceType: 'accounting.voucher-draft',
      sourceId: draft.id,
    });
  });

  it('lets an unbalanced draft be saved and fixed, but not posted', async () => {
    const draft = await create({
      lines: [
        { ledgerId: debit, side: 'debit', minor: '500' },
        { ledgerId: credit, side: 'credit', minor: '400' },
      ],
    });
    await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(400);
    await as(token)
      .put(`/accounting/voucher-drafts/${draft.id}`, body({}, '500'))
      .expect(200);
    await as(token)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(200);
  });

  it('freezes posted and cancelled drafts', async () => {
    const posted = await create();
    await as(token)
      .post(`/accounting/voucher-drafts/${posted.id}/post`)
      .expect(200);
    await as(token)
      .put(`/accounting/voucher-drafts/${posted.id}`, body())
      .expect(409);
    await as(token)
      .post(`/accounting/voucher-drafts/${posted.id}/cancel`)
      .expect(409);

    const dropped = await create();
    await as(token)
      .post(`/accounting/voucher-drafts/${dropped.id}/cancel`)
      .expect(200);
    await as(token)
      .post(`/accounting/voucher-drafts/${dropped.id}/post`)
      .expect(409);
    const db = app.get(TenantDbService);
    await expect(
      db.withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (d) =>
          d.execute(
            sql`UPDATE ac_voucher_drafts SET status = 'draft' WHERE id = ${dropped.id}::uuid`,
          ),
      ),
    ).rejects.toThrow();
  });

  it('refuses kinds that have their own documents', async () => {
    await as(token)
      .post('/accounting/voucher-drafts', body({ voucherTypeId: salesTypeId }))
      .expect(400);
    // The key is made by the server, so a client cannot send one.
    await as(token)
      .post('/accounting/voucher-drafts', body({ idempotencyKey: 'mine-1234' }))
      .expect(400);
    await as(token)
      .post('/accounting/voucher-drafts', body({ voucherTypeId: randomUUID() }))
      .expect(404);
  });

  it('keeps one tenant out of another', async () => {
    const draft = await create();
    await as(otherToken)
      .get(`/accounting/voucher-drafts/${draft.id}`)
      .expect(404);
    await as(otherToken)
      .post(`/accounting/voucher-drafts/${draft.id}/post`)
      .expect(404);
  });
});
