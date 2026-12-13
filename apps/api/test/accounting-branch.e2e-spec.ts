import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Voucher branch (e2e, ADR 0091)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let income: string;
  let cash: string;
  let branchId: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);
  const key = () => `k-${randomUUID()}`;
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
  const expense = (over: Record<string, unknown> = {}) => ({
    date: '2026-06-03',
    currency: 'INR',
    idempotencyKey: key(),
    paidFromLedgerId: cash,
    items: [{ ledgerId: income, amountMinor: '7500' }],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
    income = await ledger('EXP-1', 'expense', 'Operating Expenses');
    cash = await ledger('CASH-1', 'asset', 'Cash');
    branchId = (
      await post('/org/branches', { code: 'BLR-01', name: 'Bengaluru' }).expect(
        201,
      )
    ).body.id;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('posts without a branch exactly as before', async () => {
    const v = (await post('/accounting/expenses', expense()).expect(201)).body;
    expect(v.branchId).toBeNull();
  });

  it('stores the branch on the voucher and replays the same request', async () => {
    const body = expense({ branchId });
    const first = (await post('/accounting/expenses', body).expect(201)).body;
    expect(first.branchId).toBe(branchId);
    const again = (await post('/accounting/expenses', body).expect(201)).body;
    expect(again.replayed).toBe(true);
    expect(again.id).toBe(first.id);
  });

  it('returns each voucher branch in the day book', async () => {
    const book = (await get('/accounting/reports/day-book').expect(200)).body;
    const rows = book.rows as Array<{ branchId: string | null }>;
    expect(rows.some((r) => r.branchId === branchId)).toBe(true);
    expect(rows.some((r) => r.branchId === null)).toBe(true);
  });

  it('treats the same key with another branch as a different request (409)', async () => {
    const other = (
      await post('/org/branches', { code: 'MUM-01', name: 'Mumbai' }).expect(
        201,
      )
    ).body.id;
    const body = expense({ branchId });
    await post('/accounting/expenses', body).expect(201);
    await post('/accounting/expenses', { ...body, branchId: other }).expect(
      409,
    );
    await post('/accounting/expenses', {
      ...body,
      branchId: undefined,
    }).expect(409);
  });

  it('refuses an unknown, malformed or inactive branch without posting', async () => {
    await post(
      '/accounting/expenses',
      expense({ branchId: randomUUID() }),
    ).expect(400);
    await post('/accounting/expenses', expense({ branchId: 'nope' })).expect(
      400,
    );
    const dead = (
      await post('/org/branches', { code: 'OLD-01', name: 'Closed' }).expect(
        201,
      )
    ).body.id;
    await patch(`/org/branches/${dead}`, { isActive: false }).expect(200);
    await post('/accounting/expenses', expense({ branchId: dead })).expect(400);
  });

  it('lets a reversal inherit the branch even after the branch is deactivated', async () => {
    const temp = (
      await post('/org/branches', { code: 'TMP-01', name: 'Temporary' }).expect(
        201,
      )
    ).body.id;
    const v = (
      await post('/accounting/expenses', expense({ branchId: temp })).expect(
        201,
      )
    ).body;
    await patch(`/org/branches/${temp}`, { isActive: false }).expect(200);
    const rev = (
      await post(`/accounting/vouchers/${v.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    expect(rev.branchId).toBe(temp);
  });

  it('accepts a branch on a manual voucher too', async () => {
    const res = (
      await post('/accounting/vouchers', {
        voucherTypeId: (
          await get('/accounting/voucher-types?search=Journal').expect(200)
        ).body.rows[0].id,
        voucherDate: '2026-06-04',
        currency: 'INR',
        idempotencyKey: key(),
        branchId,
        lines: [
          { ledgerId: income, side: 'debit', minor: '100' },
          { ledgerId: cash, side: 'credit', minor: '100' },
        ],
      }).expect(201)
    ).body;
    expect(res.branchId).toBe(branchId);
  });
});
