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

describe('Accounting period ranges, from and to date (e2e)', () => {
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

  const range = (over: Record<string, unknown> = {}) => ({
    from: '2026-04-01',
    to: '2026-06-30',
    reason: 'Q1 filed',
    ...over,
  });
  let lockId: string;

  it('lets a member read the periods but not lock or unlock a range', async () => {
    await as(memberToken)(api().get('/api/v1/accounting/periods')).expect(200);
    await as(memberToken)(api().post('/api/v1/accounting/periods/ranges'))
      .send(range())
      .expect(403);
  });

  it('locks a range and refuses vouchers inside it but not just outside it', async () => {
    const created = (
      await post('/accounting/periods/ranges', range()).expect(201)
    ).body;
    lockId = created.id;
    expect(created).toMatchObject({
      fromDate: '2026-04-01',
      toDate: '2026-06-30',
      unlockedAt: null,
    });
    for (const d of ['2026-04-01', '2026-05-15', '2026-06-30']) {
      const r = await post(
        '/accounting/vouchers',
        voucher({ voucherDate: d }),
      ).expect(409);
      expect(r.body.message).toMatch(/2026-04-01 to 2026-06-30 is locked/);
    }
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-03-31' }),
    ).expect(201);
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-07-01' }),
    ).expect(201);
    expect(
      (await get('/accounting/periods').expect(200)).body.ranges,
    ).toHaveLength(1);
  });

  it('leaves a gap before and after the range open, independent of the through-date lock', async () => {
    // A range does not touch the through-date lock.
    expect(
      (await get('/accounting/periods').expect(200)).body.lockedThrough,
    ).toBeNull();
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-09-01' }),
    ).expect(201);
  });

  it('refuses an overlapping range, a backwards range, a future end and bad dates', async () => {
    await post(
      '/accounting/periods/ranges',
      range({ from: '2026-06-01', to: '2026-07-31' }),
    ).expect(409);
    await post(
      '/accounting/periods/ranges',
      range({ from: '2026-04-01', to: '2026-04-01' }),
    ).expect(409);
    await post(
      '/accounting/periods/ranges',
      range({ from: '2026-08-01', to: '2026-07-01' }),
    ).expect(400);
    await post(
      '/accounting/periods/ranges',
      range({ from: '2026-08-01', to: '2999-01-01' }),
    ).expect(400);
    await post(
      '/accounting/periods/ranges',
      range({ from: '2026-02-30', to: '2026-03-01' }),
    ).expect(400);
    await post('/accounting/periods/ranges', range({ from: 'x' })).expect(400);
    // An adjacent range (the day after) is fine.
    const next = (
      await post(
        '/accounting/periods/ranges',
        range({ from: '2026-07-02', to: '2026-07-31', reason: '' }),
      ).expect(201)
    ).body;
    await post(`/accounting/periods/ranges/${next.id}/unlock`, {
      reason: 'test cleanup',
    }).expect(200);
  });

  it('enforces the lock in the database even when the service is bypassed', async () => {
    // A voucher exists once the previous tests posted one, so copy its type and series for a raw insert.
    await expect(
      raw(sql`INSERT INTO ac_vouchers (voucher_type_id, series_id, number_value, number, voucher_date, currency, total_minor, idempotency_key, request_hash)
              SELECT voucher_type_id, series_id, 700001, 'Z', '2026-05-01'::date, 'INR', 1, ${key()}, repeat('0', 64) FROM ac_vouchers LIMIT 1`),
    ).rejects.toThrow(/2026-04-01 to 2026-06-30 is locked/);
  });

  it('never deletes or edits a lock, only unlocks it once, with a reason', async () => {
    await expect(raw(sql`DELETE FROM ac_period_locks`)).rejects.toThrow(
      /cannot be changed or deleted/,
    );
    await expect(
      raw(sql`UPDATE ac_period_locks SET to_date = '2026-12-31'`),
    ).rejects.toThrow(/cannot be changed or deleted/);
    await expect(raw(sql`TRUNCATE ac_period_locks`)).rejects.toThrow(
      /cannot be changed or deleted|cannot truncate/,
    );
    await post(`/accounting/periods/ranges/${lockId}/unlock`, {
      reason: 'x',
    }).expect(400); // too short
    await post(`/accounting/periods/ranges/${lockId}/unlock`, {}).expect(400);
    await post(`/accounting/periods/ranges/${randomUUID()}/unlock`, {
      reason: 'no such lock',
    }).expect(404);
  });

  it('reopens a range with a reason, keeps it as history, and the dates post again', async () => {
    const un = (
      await post(`/accounting/periods/ranges/${lockId}/unlock`, {
        reason: 'late invoice',
      }).expect(200)
    ).body;
    expect(un).toMatchObject({ id: lockId, unlockReason: 'late invoice' });
    expect(un.unlockedAt).toBeTruthy();
    await post(
      '/accounting/vouchers',
      voucher({ voucherDate: '2026-05-15' }),
    ).expect(201);
    await post(`/accounting/periods/ranges/${lockId}/unlock`, {
      reason: 'again',
    }).expect(409); // already unlocked
    const ranges = (await get('/accounting/periods').expect(200)).body.ranges;
    expect(
      ranges.find((r: { id: string }) => r.id === lockId).unlockReason,
    ).toBe('late invoice');
    // The range can be locked again once it is unlocked (the overlap rule only covers active locks).
    await post(
      '/accounting/periods/ranges',
      range({ reason: 'locked again' }),
    ).expect(201);
  });

  it('refuses a reversal dated inside a locked range', async () => {
    const v = (
      await post(
        '/accounting/vouchers',
        voucher({ voucherDate: '2026-12-01' }),
      ).expect(201)
    ).body;
    await post(
      '/accounting/periods/ranges',
      range({ from: '2026-12-01', to: '2026-12-02', reason: 'month end' }),
    ).expect(201);
    await post(`/accounting/vouchers/${v.id}/reverse`, {
      idempotencyKey: key(),
      voucherDate: '2026-12-01',
    }).expect(409);
  });
});
