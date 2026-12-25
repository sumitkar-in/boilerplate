import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting ledger controls (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  const api = () => request(app.getHttpServer());
  const get = (url: string) =>
    api().get(`/api/v1${url}`).set('Authorization', `Bearer ${token}`);
  const send = (method: 'post' | 'patch', url: string, body: object) =>
    api()
      [method](`/api/v1${url}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  type Row = { id: string; code: string; nature: string };
  let journal: string;
  let rent: Row;
  let cash: Row;
  let key = 0;

  const post = (ledgerId: string) =>
    send('post', '/accounting/vouchers', {
      voucherTypeId: journal,
      voucherDate: new Date().toISOString().slice(0, 10),
      currency: 'INR',
      idempotencyKey: `chart-e2e-${(key += 1)}`,
      lines: [
        { ledgerId, side: 'debit', minor: '5000' },
        { ledgerId: cash.id, side: 'credit', minor: '5000' },
      ],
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
    ).body.accessToken as string;
    await send('post', '/accounting/chart/seed-default', {}).expect(201);
    await send('post', '/accounting/voucher-types/seed-default', {}).expect(
      201,
    );
    await api()
      .put('/api/v1/accounting/settings/base-currency')
      .set('Authorization', `Bearer ${token}`)
      .send({ currency: 'INR' })
      .expect(200);
    journal = (
      (await get('/accounting/voucher-types?limit=50').expect(200)).body
        .rows as Array<{ id: string; kind: string }>
    ).find((v) => v.kind === 'journal')!.id;
    const ledgers = (await get('/accounting/ledgers?limit=200').expect(200))
      .body.rows as Array<Row & { groupId: string }>;
    cash = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!;
    const expense = ledgers.find((l) => l.nature === 'expense')!;
    rent = (
      await send('post', '/accounting/ledgers', {
        name: 'Office rent',
        code: 'RENT-1',
        nature: 'expense',
        groupId: expense.groupId,
      }).expect(201)
    ).body as Row;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses new entries on an inactive ledger but still reverses old ones', async () => {
    const voucher = (await post(rent.id).expect(201)).body as { id: string };
    await send('patch', `/accounting/ledgers/${rent.id}`, {
      isActive: false,
    }).expect(200);
    await post(rent.id).expect(400);
    await send('post', `/accounting/vouchers/${voucher.id}/reverse`, {
      idempotencyKey: 'chart-e2e-reverse',
    }).expect(201);
    await send('patch', `/accounting/ledgers/${rent.id}`, {
      isActive: true,
    }).expect(200);
  });

  it('asks for a cost centre when the ledger requires one', async () => {
    await send('patch', `/accounting/ledgers/${rent.id}`, {
      requiresCostCentre: true,
    }).expect(200);
    await post(rent.id).expect(400);
    await send('patch', `/accounting/ledgers/${rent.id}`, {
      requiresCostCentre: false,
    }).expect(200);
    await post(rent.id).expect(201);
  });

  it('takes one opening balance, then merges into a ledger of the same nature', async () => {
    const assets = (await get('/accounting/ledgers?limit=200').expect(200)).body
      .rows as Array<Row & { groupId: string }>;
    const groupId = assets.find((l) => l.nature === 'asset')!.groupId;
    const make = async (code: string) =>
      (
        await send('post', '/accounting/ledgers', {
          name: code,
          code,
          nature: 'asset',
          groupId,
        }).expect(201)
      ).body as Row;
    const from = await make('ADV-OLD');
    const to = await make('ADV-NEW');
    const opening = {
      date: '2020-04-01',
      side: 'debit',
      amountMinor: '700',
      idempotencyKey: 'ledger-opening-1',
    };
    const first = await send(
      'post',
      `/accounting/ledgers/${from.id}/opening-balance`,
      opening,
    ).expect(201);
    const again = await send(
      'post',
      `/accounting/ledgers/${from.id}/opening-balance`,
      opening,
    ).expect(201);
    expect(again.body.voucherId).toBe(first.body.voucherId);
    await send('post', `/accounting/ledgers/${from.id}/opening-balance`, {
      ...opening,
      idempotencyKey: 'ledger-opening-2',
    }).expect(409);
    const today = new Date().toISOString().slice(0, 10);
    const merge = {
      targetId: to.id,
      date: today,
      idempotencyKey: 'ledger-merge-1',
    };
    await send('post', `/accounting/ledgers/${from.id}/merge`, {
      ...merge,
      targetId: rent.id,
    }).expect(400);
    const done = await send(
      'post',
      `/accounting/ledgers/${from.id}/merge`,
      merge,
    ).expect(201);
    expect(done.body.voucherIds).toHaveLength(1);
    const rows = (await get('/accounting/chart/balances').expect(200)).body
      .rows as Array<{ ledgerId: string; balanceMinor: string }>;
    const balance = (id: string) =>
      rows.find((r) => r.ledgerId === id)?.balanceMinor;
    expect(balance(from.id)).toBe('0');
    expect(balance(to.id)).toBe('700');
    const repeat = await send(
      'post',
      `/accounting/ledgers/${from.id}/merge`,
      merge,
    ).expect(201);
    expect(repeat.body.voucherIds).toEqual([]);
    await post(from.id).expect(400);
  });

  it('filters the general ledger without moving its running balance', async () => {
    type Gl = {
      total: number;
      rows: Array<{
        number: string;
        reversed: boolean;
        counter: string;
        balance: { minor: string };
      }>;
      closing: { minor: string };
    };
    const gl = async (extra = '') =>
      (
        await get(
          `/accounting/reports/ledger?ledgerId=${rent.id}${extra}`,
        ).expect(200)
      ).body as Gl;
    const all = await gl();
    const live = all.rows.filter((r) => !r.reversed);
    const hidden = await gl('&reversed=hide');
    expect(hidden.total).toBe(live.length);
    expect(hidden.rows.map((r) => r.balance.minor)).toEqual(
      live.map((r) => r.balance.minor),
    );
    expect(hidden.closing).toEqual(all.closing);
    expect(all.rows[0].counter).toBeTruthy();
    const one = await gl(`&find=${encodeURIComponent(all.rows[1].number)}`);
    expect(one.rows).toHaveLength(1);
    expect(one.rows[0].balance).toEqual(all.rows[1].balance);
    expect((await gl('&side=credit&kind=journal')).rows.length).toBe(
      all.rows.filter((r) => r.reversed).length / 2,
    );
  });

  it('orders sibling groups without changing a total', async () => {
    type Node = { id: string; name: string; parentId: string | null };
    const roots = async () =>
      (await get('/accounting/chart/tree').expect(200)).body as Node[];
    const statement = async () =>
      (await get('/accounting/reports/balance-sheet').expect(200)).body as {
        liabilitiesAndEquityMinor: string;
      };
    const before = await roots();
    const total = (await statement()).liabilitiesAndEquityMinor;
    const ids = before.map((g) => g.id).reverse();
    await api()
      .put('/api/v1/accounting/groups/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ ids })
      .expect(200);
    expect((await roots()).map((g) => g.id)).toEqual(ids);
    expect((await statement()).liabilitiesAndEquityMinor).toBe(total);
    await api()
      .put('/api/v1/accounting/groups/order')
      .set('Authorization', `Bearer ${token}`)
      .send({ ids: ids.slice(1) })
      .expect(400);
  });

  it('gives balances that match the entries', async () => {
    const res = await get('/accounting/chart/balances').expect(200);
    const row = (
      res.body.rows as Array<{ ledgerId: string; balanceMinor: string }>
    ).find((r) => r.ledgerId === rent.id);
    expect(row?.balanceMinor).toBe('5000');
  });
});
