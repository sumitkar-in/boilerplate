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

describe('Accounting period locks (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let tenantDb: TenantDbService;
  let typeId: string;
  let debit: string;
  let credit: string;
  const api = () => request(app.getHttpServer());
  const as = (t: string) => (r: request.Test) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => as(token)(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    as(token)(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    as(token)(api().put(`/api/v1${url}`)).send(body);
  const ctx = () => ({ id: tenant.tenantId, schemaName: tenant.schemaName });
  // Drizzle wraps the Postgres error; surface the trigger's own message (on `cause`).
  const raw = (q: ReturnType<typeof sql>) =>
    tenantDb
      .withTenantDb(ctx(), (db) => db.execute(q))
      .catch((e: { message: string; cause?: { message?: string } }) => {
        throw new Error(e.cause?.message ?? e.message);
      });
  const key = () => `k-${randomUUID()}`;
  const voucher = (over: Record<string, unknown> = {}) => ({
    voucherTypeId: typeId,
    voucherDate: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    lines: [
      { ledgerId: debit, side: 'debit', minor: '100' },
      { ledgerId: credit, side: 'credit', minor: '100' },
    ],
    ...over,
  });
  const today = () => new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    app = await createTestApp();
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    const memberEmail = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email: memberEmail,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    memberToken = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: memberEmail, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    typeId = (
      await get('/accounting/voucher-types?search=JV').expect(200)
    ).body.rows.find((t: { code: string }) => t.code === 'JV').id;
    const ledgers = (
      await get('/accounting/ledgers?search=SYS-&limit=50').expect(200)
    ).body.rows as Array<{ id: string; code: string }>;
    debit = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    credit = ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('starts with no lock and an empty history', async () => {
    expect((await get('/accounting/periods').expect(200)).body).toMatchObject({
      lockedThrough: null,
      baseCurrency: 'INR',
      history: [],
    });
  });

  it('refuses postings on or before the lock date, allows the day after, and replays earlier ones', async () => {
    const before = voucher({ voucherDate: '2026-06-01' });
    const posted = (await post('/accounting/vouchers', before).expect(201))
      .body;
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-06-30',
    }).expect(200);

    // a retry of a voucher posted before the lock still replays
    const retry = (await post('/accounting/vouchers', before).expect(201)).body;
    expect(retry).toMatchObject({ id: posted.id, replayed: true });

    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-06-15' }),
    ).expect(409);
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-06-30' }),
    ).expect(409); // the lock date itself
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-07-01' }),
    ).expect(201);
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2020-01-01' }),
    ).expect(409);
  });

  it('reverses a locked-period voucher with a date after the lock, not inside it', async () => {
    const original = (
      await post(
        '/accounting/vouchers',
        voucher({ voucherDate: '2026-07-05' }),
      ).expect(201)
    ).body;
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-07-10',
    }).expect(200);
    await post(`/accounting/vouchers/${original.id}/reverse`, {
      idempotencyKey: key(),
      voucherDate: '2026-07-05',
    }).expect(409);
    const rev = (
      await post(`/accounting/vouchers/${original.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    expect(rev.voucherDate).toBe(today()); // default date is today, after the lock
  });

  it('validates lock changes', async () => {
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-07-10',
    }).expect(400); // no-op
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-02-30',
    }).expect(400);
    await put('/accounting/periods/lock', { lockedThrough: 'tomorrow' }).expect(
      400,
    );
    await put('/accounting/periods/lock', {}).expect(400); // the key is required, null removes the lock
    const t = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    await put('/accounting/periods/lock', { lockedThrough: t }).expect(400); // future
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-01-31',
      reason: 'x'.repeat(501),
    }).expect(400);
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-06-30',
    }).expect(400); // reopening needs a reason
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-06-30',
      reason: 'no',
    }).expect(400);
  });

  it('reopens with a reason, logs every change, and lets postings through again', async () => {
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-06-30',
      reason: 'late supplier invoice',
    }).expect(200);
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-07-02' }),
    ).expect(201);
    await put('/accounting/periods/lock', {
      lockedThrough: null,
      reason: 'audit adjustments',
    }).expect(200);
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-06-10' }),
    ).expect(201);

    const body = (await get('/accounting/periods').expect(200)).body;
    expect(body.lockedThrough).toBeNull();
    expect(
      body.history.map(
        (h: { lockedThrough: string | null }) => h.lockedThrough,
      ),
    ).toEqual([null, '2026-06-30', '2026-07-10', '2026-06-30']);
    expect(body.history[0]).toMatchObject({
      previousLockedThrough: '2026-06-30',
      reason: 'audit adjustments',
    });
    const events = await raw(
      sql`SELECT event_type FROM event_outbox WHERE event_type LIKE 'accounting.period.%' ORDER BY created_at`,
    );
    expect(events.rows.map((r) => r.event_type)).toEqual([
      'accounting.period.locked',
      'accounting.period.locked',
      'accounting.period.unlocked',
      'accounting.period.unlocked',
    ]);
  });

  it('is enforced by the database when the service is bypassed', async () => {
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-08-31',
    }).expect(200);
    const insert = (date: string) =>
      raw(sql`INSERT INTO ac_vouchers (voucher_type_id, series_id, number_value, number, voucher_date, currency, total_minor, idempotency_key, request_hash)
      SELECT voucher_type_id, series_id, 700001, 'Z', ${date}::date, 'INR', 1, ${key()}, repeat('0', 64) FROM ac_vouchers LIMIT 1`);
    await expect(insert('2026-08-31')).rejects.toThrow(
      /locked through 2026-08-31/,
    );
    await expect(insert('2026-01-01')).rejects.toThrow(/locked through/);
    // the day after passes the lock rule and then fails the (deferred) balance rule at commit, proving the order
    await expect(insert('2026-09-01')).rejects.toThrow(/not balanced/);
  });

  it('keeps the lock log append-only', async () => {
    await expect(
      raw(sql`UPDATE ac_period_lock_log SET reason = 'x'`),
    ).rejects.toThrow(/append-only/);
    await expect(raw(sql`DELETE FROM ac_period_lock_log`)).rejects.toThrow(
      /append-only/,
    );
    await expect(raw(sql`TRUNCATE ac_period_lock_log`)).rejects.toThrow(
      /append-only/,
    );
  });

  it('lets a member read periods but not change them, and not reverse a voucher', async () => {
    const m = (r: request.Test) => as(memberToken)(r);
    await m(api().get('/api/v1/accounting/periods')).expect(200);
    await m(api().put('/api/v1/accounting/periods/lock'))
      .send({ lockedThrough: null, reason: 'trying' })
      .expect(403);
    await m(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(403);
    const v = (
      await m(api().post('/api/v1/accounting/vouchers'))
        .send(voucher({ voucherDate: '2026-12-01' }))
        .expect(201)
    ).body;
    await m(api().post(`/api/v1/accounting/vouchers/${v.id}/reverse`))
      .send({ idempotencyKey: key() })
      .expect(403);
    await m(api().post('/api/v1/accounting/chart/seed-default')).expect(403);
  });
});
