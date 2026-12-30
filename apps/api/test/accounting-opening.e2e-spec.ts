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

describe('Party opening balances (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let viewerToken: string;
  let income: string;
  let customer: { id: string; receivableLedgerId: string };
  let vendor: { id: string; payableLedgerId: string };
  const extra: Record<string, { id: string }> = {};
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
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    for (const role of ['member', 'viewer']) {
      const email = `${role}-${tenant.slug}@e2e.test`;
      await post('/auth/users', {
        email,
        role,
        password: 'E2eMemberPassw0rd!',
      }).expect(201);
    }
    memberToken = await login(
      `member-${tenant.slug}@e2e.test`,
      'E2eMemberPassw0rd!',
    );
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
      }).expect(201)
    ).body;
    vendor = (
      await post('/accounting/parties', {
        code: 'V001',
        name: 'Supplies Co',
        kind: 'vendor',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const url = (id: string) => `/accounting/parties/${id}/opening-balance`;
  const opening = (over: Record<string, unknown> = {}) => ({
    date: '2026-04-01',
    side: 'receivable',
    balance: 'owed',
    amountMinor: '250000',
    idempotencyKey: key(),
    ...over,
  });

  beforeAll(async () => {
    for (const [name, kind] of [
      ['advance', 'customer'],
      ['vendor2', 'vendor'],
      ['late', 'customer'],
      ['fixme', 'customer'],
      ['memberParty', 'customer'],
    ]) {
      extra[name] = (
        await post('/accounting/parties', {
          code: name.toUpperCase(),
          name,
          kind,
        }).expect(201)
      ).body;
    }
  });

  it('posts a customer balance as a dated voucher with a bill, against the opening ledger', async () => {
    const res = await post(url(customer.id), opening()).expect(201);
    expect(res.body).toMatchObject({
      voucherDate: '2026-04-01',
      totalMinor: '250000',
      replayed: false,
      sourceType: 'accounting.party-opening',
      sourceId: customer.id,
    });
    expect(res.body.bills).toHaveLength(1);
    expect(res.body.bills[0]).toMatchObject({
      amountMinor: '250000',
      direction: 'receivable',
      dueDate: '2026-04-01',
    });
  });

  it('takes a second party straight after: opening vouchers do not block each other', async () => {
    const res = await post(
      url(vendor.id),
      opening({ side: 'payable', billNo: 'V-OPEN-1', date: '2026-04-02' }),
    ).expect(201);
    expect(res.body.bills[0]).toMatchObject({
      billNo: 'V-OPEN-1',
      direction: 'payable',
    });
  });

  it('refuses a second opening balance for the same party, but replays the same request', async () => {
    await post(url(customer.id), opening()).expect(409);
    // Each bill still open can be brought in, once.
    const another = opening({ billNo: 'OLD-7', dueDate: '2026-04-20' });
    await post(url(customer.id), another).expect(201);
    await post(url(customer.id), opening({ billNo: 'OLD-7' })).expect(409);
    await post(url(customer.id), opening({ billNo: 'OLD-8' })).expect(201);
    const body = opening({ balance: 'advance' });
    const first = await post(url(extra.advance.id), body).expect(201);
    expect(first.body.bills).toEqual([]); // an advance has no bill
    const replay = await post(url(extra.advance.id), body).expect(201);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.id).toBe(first.body.id);
  });

  it('needs the vendor bill number, refuses bills on an advance and the wrong side for the kind', async () => {
    const id = extra.vendor2.id;
    await post(url(id), opening({ side: 'payable' })).expect(400);
    await post(
      url(id),
      opening({ side: 'payable', balance: 'advance', billNo: 'x' }),
    ).expect(400);
    await post(url(id), opening({ side: 'receivable' })).expect(400);
  });

  it('must be dated on or before the first transaction', async () => {
    await post('/accounting/invoices/sales', {
      partyId: customer.id,
      date: '2026-05-10',
      currency: 'INR',
      idempotencyKey: key(),
      items: [{ ledgerId: income, amountMinor: '1000' }],
    }).expect(201);
    const id = extra.late.id;
    await post(url(id), opening({ date: '2026-05-11' })).expect(400);
    await post(url(id), opening({ date: '2026-05-10' })).expect(201);
  });

  it('is corrected by reversing the voucher, after which a new opening balance can be posted', async () => {
    const id = extra.fixme.id;
    const posted = await post(url(id), opening({ date: '2026-04-03' })).expect(
      201,
    );
    await post(url(id), opening({ date: '2026-04-03' })).expect(409);
    await post(`/accounting/vouchers/${posted.body.id}/reverse`, {
      idempotencyKey: key(),
    }).expect(201);
    await post(
      url(id),
      opening({ date: '2026-04-03', amountMinor: '1' }),
    ).expect(201);
  });

  it('lets a member post, a viewer only read, and 404s an unknown party', async () => {
    const id = extra.memberParty.id;
    await post(url(id), opening(), viewerToken).expect(403);
    await post(url(id), opening(), memberToken).expect(201);
    await post(url(randomUUID()), opening()).expect(404);
  });
});
