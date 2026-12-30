import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  GSP_PROVIDER,
  type GspProvider,
} from '../src/core/adapters/gsp/gsp.port';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { sql } from 'drizzle-orm';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Cancelling an IRN (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let viewerToken: string;
  const cancelled: string[] = [];
  let income: string;
  let customer: { id: string; receivableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const key = () => `k-${randomUUID()}`;

  const login = async (email: string, password: string) =>
    (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
  const group = async (name: string) =>
    (
      await get(`/accounting/groups?search=${encodeURIComponent(name)}`).expect(
        200,
      )
    ).body.rows.find((g: { name: string }) => g.name === name).id as string;
  const ledger = async (code: string, nature: string, groupName: string) =>
    (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: await group(groupName),
      }).expect(201)
    ).body.id as string;

  beforeAll(async () => {
    app = await createTestApp();
    // The configured provider is "none"; stand in for a real one that accepts the cancellation.
    const gsp = app.get<GspProvider>(GSP_PROVIDER);
    gsp.cancelIrn = (sent) => {
      cancelled.push(sent.irn);
      return Promise.resolve();
    };
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const role of ['viewer']) {
      const email = `${role}-${tenant.slug}@e2e.test`;
      await post('/auth/users', {
        email,
        role,
        password: 'E2eMemberPassw0rd!',
      }).expect(201);
    }
    viewerToken = await login(
      `viewer-${tenant.slug}@e2e.test`,
      'E2eMemberPassw0rd!',
    );
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
    income = await ledger('INC-1', 'income', 'Sales');
    customer = (
      await post('/accounting/parties', {
        code: 'C001',
        name: 'Acme',
        kind: 'customer',
        taxId: '29ABCDE1234F1ZW',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const raise = async () =>
    (
      await post('/accounting/invoices/sales', {
        partyId: customer.id,
        date: '2026-06-01',
        currency: 'INR',
        idempotencyKey: key(),
        items: [{ ledgerId: income, amountMinor: '1000' }],
      }).expect(201)
    ).body.id as string;
  /** As the worker leaves it after the provider answers. */
  const issued = (voucherId: string, type = 'einvoice', hoursAgo = 0) =>
    app.get(TenantDbService).withTenantDb(
      {
        tenantId: tenant.tenantId,
        tenantSlug: tenant.slug,
        schemaName: tenant.schemaName,
      } as never,
      (db) =>
        db.execute(sql`INSERT INTO ac_einvoices (voucher_id, doc_type, status, reference, updated_at)
          VALUES (${voucherId}::uuid, ${type}, 'generated', 'IRN-1', now() - make_interval(hours => ${hoursAgo}))`),
    );
  const row = async (voucherId: string) =>
    (await get('/accounting/einvoices?limit=200').expect(200)).body.rows.find(
      (r: { voucherId: string }) => r.voucherId === voucherId,
    ) as { einvoiceStatus: string } | undefined;
  const cancel = (voucherId: string, over: object = {}, t = token) =>
    post(
      `/accounting/einvoices/${voucherId}/cancel`,
      { reasonCode: '2', remarks: 'Wrong amount', ...over },
      t,
    );

  it('cancels an issued IRN once, and never issues another', async () => {
    const id = await raise();
    await cancel(id).expect(409);
    await issued(id);
    await cancel(id, {}, viewerToken).expect(403);
    await cancel(id, { reasonCode: '9' }).expect(400);
    await cancel(id, { remarks: '' }).expect(400);
    expect((await cancel(id)).body).toEqual({ status: 'cancelled' });
    expect((await row(id))?.einvoiceStatus).toBe('cancelled');
    expect(cancelled).toEqual(['IRN-1']);
    await cancel(id).expect(409);
    await post(`/accounting/einvoices/${id}/submit`, {
      type: 'einvoice',
    }).expect((r) => {
      if (![400, 409].includes(r.status)) throw new Error(String(r.status));
    });
    expect((await row(id))?.einvoiceStatus).toBe('cancelled');
  });

  it('refuses after the window and while an e-way bill stands', async () => {
    const late = await raise();
    await issued(late, 'einvoice', 25);
    await cancel(late).expect(409);
    const moving = await raise();
    await issued(moving);
    await issued(moving, 'ewaybill');
    await cancel(moving).expect(409);
  });

  it('cancels the e-way bill first, and then the IRN', async () => {
    const gsp = app.get<GspProvider>(GSP_PROVIDER);
    const moved: string[] = [];
    gsp.cancelEwayBill = (sent) => {
      moved.push(sent.number);
      return Promise.resolve();
    };
    const id = await raise();
    await issued(id);
    await issued(id, 'ewaybill');
    await cancel(id).expect(409);
    expect((await cancel(id, { type: 'ewaybill' })).body).toEqual({
      status: 'cancelled',
    });
    expect(moved).toEqual(['IRN-1']);
    await cancel(id, { type: 'ewaybill' }).expect(409);
    expect((await cancel(id)).body).toEqual({ status: 'cancelled' });
  });

  it('keeps a reversed invoice listed until its IRN is cancelled', async () => {
    const id = await raise();
    await issued(id);
    await post(`/accounting/vouchers/${id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    expect(await row(id)).toBeDefined();
    expect((await cancel(id)).body).toEqual({ status: 'cancelled' });
    expect(await row(id)).toBeUndefined();
  });

  it('refuses to reverse an invoice whose IRN can no longer be cancelled', async () => {
    const id = await raise();
    await issued(id, 'einvoice', 25);
    const res = await post(`/accounting/vouchers/${id}/reverse`, {
      idempotencyKey: key(),
    }).expect(409);
    expect(res.body.message).toMatch(/credit note/);
  });

  it('keeps one company away from another', async () => {
    const id = await raise();
    await issued(id);
    const other = await provisionTestTenant({ features: ['accounting'] });
    try {
      const theirs = (
        await api()
          .post('/api/v1/auth/login')
          .set('x-tenant-id', other.slug)
          .send({ email: other.ownerEmail, password: other.ownerPassword })
          .expect(201)
      ).body.accessToken as string;
      await cancel(id, {}, theirs).expect(404);
    } finally {
      await teardownTestTenant(other);
    }
  });
});
