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

describe('Fixed assets (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let machinery: string;
  let acc: string;
  let expense: string;
  let gl: string;
  let bank: string;
  let category: string;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const ledger = async (code: string, nature: string, group: string) => {
    const groups = (
      await get(
        `/accounting/groups?search=${encodeURIComponent(group)}`,
      ).expect(200)
    ).body.rows as Array<{ id: string; name: string }>;
    return (
      await post('/accounting/ledgers', {
        name: code,
        code,
        nature,
        groupId: groups.find((g) => g.name === group)!.id,
      }).expect(201)
    ).body.id as string;
  };
  /** Debit balance of a ledger from the trial balance (credit balances are negative). */
  const balance = async (id: string) => {
    const rows = (await get('/accounting/reports/trial-balance').expect(200))
      .body.rows as Array<{
      ledgerId: string;
      closingDebitMinor: string;
      closingCreditMinor: string;
    }>;
    const r = rows.find((x) => x.ledgerId === id);
    return r ? BigInt(r.closingDebitMinor) - BigInt(r.closingCreditMinor) : 0n;
  };
  const newAsset = (assetNo: string, cost: string, extra: object = {}) =>
    post('/assets', {
      assetNo,
      name: assetNo,
      categoryId: category,
      purchaseDate: '2026-01-01',
      costMinor: cost,
      ...extra,
    });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({
      features: ['assets', 'accounting', 'employees', 'people'],
    });
    token = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', {
      currency: 'INR',
    }).expect(200);
    machinery = await ledger(
      'Machinery',
      'asset',
      'Property, Plant and Equipment',
    );
    acc = await ledger('ACCDEP', 'asset', 'Property, Plant and Equipment');
    expense = await ledger(
      'Depreciation',
      'expense',
      'Depreciation and Amortisation',
    );
    gl = await ledger('DISPGL', 'expense', 'Operating Expenses');
    bank = await ledger('DISPBANK', 'asset', 'Bank');
    category = (
      await post('/assets/categories', {
        code: 'MACH',
        name: 'Machinery',
        method: 'slm',
        usefulLifeMonths: 12,
        salvageBp: 0,
        assetLedgerId: machinery,
        accumulatedLedgerId: acc,
        expenseLedgerId: expense,
      }).expect(201)
    ).body.id;
    await put('/assets/settings', { gainLossLedgerId: gl }).expect(200);
  });

  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('refuses a category whose method lacks its data', async () => {
    await post('/assets/categories', {
      code: 'BAD',
      name: 'Bad',
      method: 'wdv',
    }).expect(400);
    await post('/assets/categories', {
      code: 'BAD',
      name: 'Bad',
      method: 'slm',
    }).expect(400);
  });

  it('registers a draft, refuses nonsense and capitalises it', async () => {
    await newAsset('A-0', '0').expect(400);
    await newAsset('A-0', '100', { salvageMinor: '101' }).expect(400);
    const a = (await newAsset('A-1', '1200000').expect(201)).body;
    expect(a.status).toBe('draft');
    expect(a.bookValueMinor).toBe('1200000');
    await newAsset('a-1', '5').expect(409);
    await post(`/assets/${a.id}/capitalise`, {
      startDate: '2025-12-31',
    }).expect(400);
    const cap = (
      await post(`/assets/${a.id}/capitalise`, {
        startDate: '2026-01-01',
      }).expect(201)
    ).body;
    expect(cap.status).toBe('active');
    await post(`/assets/${a.id}/capitalise`, {
      startDate: '2026-01-01',
    }).expect(409);
    await auth(api().patch(`/api/v1/assets/${a.id}`))
      .send({ name: 'x' })
      .expect(409);
    await auth(api().delete(`/api/v1/assets/${a.id}`)).expect(409);
  });

  it('respects period locks: a refused run leaves nothing behind', async () => {
    await put('/accounting/periods/lock', {
      lockedThrough: '2026-01-31',
      reason: 'Month end',
    }).expect(200);
    const before = await balance(expense);
    await post('/assets/depreciation/run', {
      periodEnd: '2026-01-31',
      idempotencyKey: randomUUID(),
    }).expect(409);
    expect(await balance(expense)).toBe(before);
    const after = (await get('/assets?search=A-1').expect(200)).body.rows[0];
    expect(after.depreciatedMinor).toBe('0');
    expect(
      (await get('/assets/depreciation/runs').expect(200)).body,
    ).toHaveLength(0);
    await put('/accounting/periods/lock', {
      lockedThrough: null,
      reason: 'Reopen',
    }).expect(200);
  });

  it('runs depreciation into the books, only forward, and adds up', async () => {
    const before = await balance(expense);
    const key = randomUUID();
    const run = (
      await post('/assets/depreciation/run', {
        periodEnd: '2026-01-31',
        idempotencyKey: key,
      }).expect(201)
    ).body;
    expect(run.assets).toBe(1);
    // 31 of 365 days of 1,200,000.
    const jan = (1_200_000n * 31n) / 365n;
    expect(run.totalMinor).toBe(jan.toString());
    expect((await balance(expense)) - before).toBe(jan);
    await post('/assets/depreciation/run', {
      periodEnd: '2026-01-31',
      idempotencyKey: randomUUID(),
    }).expect(409);
    const runs = (await get('/assets/depreciation/runs').expect(200)).body;
    expect(runs).toHaveLength(1);
    const lines = (
      await get(`/assets/depreciation/runs/${runs[0].id}/lines`).expect(200)
    ).body;
    expect(lines[0].amountMinor).toBe(jan.toString());
    const reg = (await get('/assets?search=A-1').expect(200)).body.rows[0];
    expect(reg.depreciatedMinor).toBe(jan.toString());
    expect(reg.bookValueMinor).toBe((1_200_000n - jan).toString());
    // Preview books nothing and shows what the run then does.
    const next = { periodEnd: '2026-02-28', idempotencyKey: randomUUID() };
    const shown = (await post('/assets/depreciation/preview', next).expect(200))
      .body;
    expect((await balance(expense)) - before).toBe(jan);
    const feb = (await post('/assets/depreciation/run', next).expect(201)).body;
    expect(feb.totalMinor).toBe(shown.totalMinor);
    await post(`/assets/depreciation/runs/${runs[0].id}/reverse`).expect(409);
    await post(`/assets/depreciation/runs/${feb.run.id}/reverse`).expect(200);
    await post(`/assets/depreciation/runs/${feb.run.id}/reverse`).expect(409);
    expect((await balance(expense)) - before).toBe(jan);
    const back = (await get('/assets?search=A-1').expect(200)).body.rows[0];
    expect(back.depreciatedMinor).toBe(jan.toString());
    await post('/assets/depreciation/run', next).expect(409);
    const again = (
      await post('/assets/depreciation/run', {
        periodEnd: '2026-02-28',
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    expect((await balance(expense)) - before).toBe(
      jan + BigInt(again.totalMinor),
    );
    await post(`/assets/depreciation/runs/${again.run.id}/reverse`).expect(200);
    // The rest of the year takes it to exactly nil.
    await post('/assets/depreciation/run', {
      periodEnd: '2026-12-31',
      idempotencyKey: randomUUID(),
    }).expect(201);
    const done = (await get('/assets?search=A-1').expect(200)).body.rows[0];
    expect(done.bookValueMinor).toBe('0');
  });

  it('disposes an asset: catch-up, gain or loss, read-only after', async () => {
    const a = (await newAsset('A-3', '1000000').expect(201)).body;
    await post(`/assets/${a.id}/capitalise`, {
      startDate: '2027-02-01',
    }).expect(201);
    await post(`/assets/${a.id}/dispose`, {
      method: 'sale',
      disposedOn: '2027-02-28',
      proceedsMinor: '100',
      idempotencyKey: randomUUID(),
    }).expect(400);
    const out = (
      await post(`/assets/${a.id}/dispose`, {
        method: 'sale',
        disposedOn: '2027-02-28',
        proceedsMinor: '950000',
        proceedsLedgerId: bank,
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    const catchup = (1_000_000n * 28n) / 365n;
    const book = 1_000_000n - catchup;
    expect(out.bookValueMinor).toBe(book.toString());
    expect(out.gainLossMinor).toBe((950_000n - book).toString());
    const after = (await get(`/assets/${a.id}`).expect(200)).body;
    expect(after.status).toBe('disposed');
    await post(`/assets/${a.id}/dispose`, {
      method: 'scrap',
      disposedOn: '2027-03-01',
      idempotencyKey: randomUUID(),
    }).expect(409);
    const summary = (await get('/assets/reports/summary').expect(200)).body;
    expect(summary[0].code).toBe('MACH');
  });

  it('charges GST on the sale of an asset and lists it in the returns', async () => {
    await post('/accounting/tax/presets/install').expect(201);
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    const { rows: codes } = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body as { rows: Array<{ id: string; code: string }> };
    const a = (await newAsset('A-GST', '1000000').expect(201)).body;
    await post(`/assets/${a.id}/capitalise`, {
      startDate: '2027-02-01',
    }).expect(201);
    const before = await balance(bank);
    const out = (
      await post(`/assets/${a.id}/dispose`, {
        method: 'sale',
        disposedOn: '2027-02-28',
        proceedsMinor: '1000000',
        proceedsLedgerId: bank,
        taxCodeId: codes.find((c) => c.code === 'TAX-18')!.id,
        hsnCode: '8471',
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    // The buyer pays the tax too, and it is no part of the gain.
    expect((await balance(bank)) - before).toBe(1_180_000n);
    expect(out.gainLossMinor).toBe(
      (1_000_000n - BigInt(out.bookValueMinor)).toString(),
    );
    const { rows } = (
      await get(
        '/accounting/tax/returns?report=gstr1&from=2027-02-01&to=2027-02-28&limit=100',
      ).expect(200)
    ).body as { rows: Array<{ section: string; hsn?: string }> };
    expect(
      rows.some((r) => r.section.startsWith('hsn') && r.hsn === '8471'),
    ).toBe(true);
  });

  it('asks a second person where depreciation needs approval', async () => {
    const a = (await newAsset('A-4', '1000000').expect(201)).body;
    await post(`/assets/${a.id}/capitalise`, {
      startDate: '2027-03-01',
    }).expect(201);
    await auth(api().put('/api/v1/assets/settings'))
      .send({ depreciationApproval: true })
      .expect(200);
    const run = { periodEnd: '2027-03-31', idempotencyKey: randomUUID() };
    await post('/assets/depreciation/run', run).expect(409);
    const sent = (await post('/assets/depreciation/requests', run).expect(201))
      .body as { id: string; approvalRequestId: string };
    await post(`/assets/depreciation/requests/${sent.id}/post`).expect(409);
    // Not their own request.
    const approve = () =>
      api()
        .post(`/api/v1/approvals/requests/${sent.approvalRequestId}/approve`)
        .send({ note: 'checked' });
    expect((await auth(approve())).status).toBeGreaterThanOrEqual(400);
    const email = `checker-${tenant.slug}@e2e.test`;
    const password = 'E2ePassw0rd!Aa1';
    await post('/auth/users', { email, role: 'admin', password }).expect(201);
    const checker = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    await approve().set('Authorization', `Bearer ${checker}`).expect(200);
    await post(`/assets/depreciation/requests/${sent.id}/post`).expect(201);
    await post(`/assets/depreciation/requests/${sent.id}/post`).expect(409);
    const lines = (await get(`/assets/${a.id}/depreciation`).expect(200)).body;
    expect(lines).toHaveLength(1);
    await auth(api().put('/api/v1/assets/settings'))
      .send({ depreciationApproval: false })
      .expect(200);
  });

  it('records maintenance, a move and an impairment that depreciation then allows for', async () => {
    const a = (await newAsset('A-5', '1000000').expect(201)).body;
    await post(`/assets/${a.id}/capitalise`, {
      startDate: '2027-04-01',
    }).expect(201);
    const loss = {
      date: '2027-04-30',
      amountMinor: '100000',
      lossLedgerId: expense,
      idempotencyKey: randomUUID(),
    };
    // Depreciation has to be booked up to the day first.
    await post(`/assets/${a.id}/impairment`, loss).expect(409);
    const run = (
      await post('/assets/depreciation/run', {
        periodEnd: '2027-04-30',
        idempotencyKey: randomUUID(),
      }).expect(201)
    ).body;
    const before = await balance(expense);
    await post(`/assets/${a.id}/impairment`, loss).expect(201);
    expect((await balance(expense)) - before).toBe(100_000n);
    await post(`/assets/depreciation/runs/${run.run.id}/reverse`).expect(409);
    await post(`/assets/${a.id}/maintenance`, {
      date: '2027-05-02',
      note: 'Serviced',
    }).expect(201);
    await post(`/assets/${a.id}/transfer`, { date: '2027-05-03' }).expect(400);
    const events = (await get(`/assets/${a.id}/events`).expect(200)).body;
    expect(events.map((e: { kind: string }) => e.kind)).toEqual([
      'maintenance',
      'impairment',
    ]);
    const csv = await get('/assets/export').expect(200);
    expect(csv.text).toContain('A-5');
    // The rest of the life takes it to nil, not below.
    await post('/assets/depreciation/run', {
      periodEnd: '2029-12-31',
      idempotencyKey: randomUUID(),
    }).expect(201);
    const done = (await get('/assets?search=A-5').expect(200)).body.rows[0];
    expect(done.bookValueMinor).toBe('0');
  });

  it('keeps members read-only', async () => {
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2eMemberPassw0rd!',
    }).expect(201);
    const member = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2eMemberPassw0rd!' })
        .expect(201)
    ).body.accessToken as string;
    const as = (r: request.Test) => r.set('Authorization', `Bearer ${member}`);
    await as(api().get('/api/v1/assets')).expect(200);
    await as(api().get('/api/v1/assets/reports/summary')).expect(200);
    await as(api().post('/api/v1/assets').send({})).expect(403);
    await as(
      api()
        .post('/api/v1/assets/depreciation/run')
        .send({ periodEnd: '2030-01-31', idempotencyKey: randomUUID() }),
    ).expect(403);
  });

  it('lets only the current holder confirm receipt, once', async () => {
    const hire = async (n: number) =>
      (
        await post('/employees', {
          name: `Holder ${n}`,
          phone: `+91960000000${n}`,
          email: `holder${n}-${tenant.slug}@example.com`,
        }).expect(201)
      ).body.id as string;
    const me = await hire(1);
    const other = await hire(2);
    const userId = (
      JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
        sub: string;
      }
    ).sub;
    await put(`/people/profiles/${me}/user-link`, { userId }).expect(200);
    const asset = (
      await newAsset('MINE-1', '100000', { custodianEmployeeId: me }).expect(
        201,
      )
    ).body as { id: string };
    const mine = async () =>
      (await auth(api().get('/api/v1/assets/mine')).expect(200)).body as {
        id: string;
        acknowledgedAt: string | null;
      }[];
    const confirm = () => post(`/assets/mine/${asset.id}/acknowledge`, {});
    expect((await mine())[0]).toMatchObject({
      id: asset.id,
      acknowledgedAt: null,
    });
    await confirm().expect(201);
    await confirm().expect(409);
    expect((await mine())[0].acknowledgedAt).not.toBeNull();

    const move = (custodianEmployeeId: string) =>
      auth(api().patch(`/api/v1/assets/${asset.id}`)).send({
        custodianEmployeeId,
      });
    await move(other).expect(200);
    expect(await mine()).toEqual([]);
    await confirm().expect(404);
    // Handed back: an earlier confirmation does not carry over.
    await move(me).expect(200);
    expect((await mine())[0].acknowledgedAt).toBeNull();
  });
});
