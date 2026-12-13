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

type Line = { ledgerId: string; debitMinor: string; creditMinor: string };

describe('Tax policy: rounding, credit rules and ledger map (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let income: string;
  let expense: string;
  let codeId: Record<string, string>;
  let customerIn: { id: string; receivableLedgerId: string };
  let customerOut: { id: string };
  let vendor: { id: string; payableLedgerId: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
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
  const ledgerByCode = async (code: string) =>
    (
      await get(`/accounting/ledgers?search=${code}&limit=50`).expect(200)
    ).body.rows.find((l: { code: string }) => l.code === code) as {
      id: string;
      isSystem: boolean;
      nature: string;
    };
  const net = (lines: Line[], ledgerId: string) =>
    lines
      .filter((l) => l.ledgerId === ledgerId)
      .reduce((s, l) => s + BigInt(l.debitMinor) - BigInt(l.creditMinor), 0n);
  const sale = (over: Record<string, unknown> = {}) => ({
    partyId: customerIn.id,
    date: '2026-06-01',
    currency: 'INR',
    idempotencyKey: key(),
    dueDate: '2026-12-31',
    items: [
      { ledgerId: income, amountMinor: '100000', taxCodeId: codeId['TAX-18'] },
    ],
    ...over,
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await provisionTestTenant({ features: ['accounting'] });
    token = await login(tenant.ownerEmail, tenant.ownerPassword);
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2ePassw0rd!Aa1',
    }).expect(201);
    memberToken = await login(email, 'E2ePassw0rd!Aa1');
    await post('/accounting/chart/seed-default').expect(201);
    await post('/accounting/voucher-types/seed-default').expect(201);
    await put('/accounting/settings/base-currency', { currency: 'INR' }).expect(
      200,
    );
    income = await ledger('INC-1', 'income', 'Sales');
    expense = await ledger('EXP-1', 'expense', 'Operating Expenses');
    customerIn = (
      await post('/accounting/parties', {
        code: 'C-IN',
        name: 'Local',
        kind: 'customer',
      }).expect(201)
    ).body;
    customerOut = (
      await post('/accounting/parties', {
        code: 'C-OUT',
        name: 'Faraway',
        kind: 'customer',
      }).expect(201)
    ).body;
    vendor = (
      await post('/accounting/parties', {
        code: 'V1',
        name: 'Supplier',
        kind: 'vendor',
      }).expect(201)
    ).body;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const purchase = (over: Record<string, unknown> = {}) => ({
    partyId: vendor.id,
    billNo: `V-${randomUUID().slice(0, 6)}`,
    date: '2026-06-02',
    currency: 'INR',
    idempotencyKey: key(),
    items: [
      { ledgerId: expense, amountMinor: '50000', taxCodeId: codeId['TAX-18'] },
    ],
    ...over,
  });
  const taxLines = async (voucherId: string) =>
    (await get(`/accounting/tax/lines?voucherId=${voucherId}`).expect(200))
      .body as Array<{
      recoverable: string;
      roundingMode: string | null;
      ledgerId: string;
      component: string;
      amountMinor: string;
    }>;

  it('reports nothing defaulted before settings are saved, and the preset rounding mode as the one in force', async () => {
    const s = (await get('/accounting/tax/settings').expect(200)).body;
    expect(s).toMatchObject({
      jurisdictionCode: null,
      scheme: null,
      priceInclusiveDefault: null,
      roundingMode: null,
      effectiveRoundingMode: 'HALF_UP',
    });
  });

  it('installs credit rules, component ledgers and the map from the preset, and repeats safely', async () => {
    const r = (await post('/accounting/tax/presets/install').expect(201)).body;
    expect(r.ledgers).toBe(9);
    expect(r.ledgersSkipped).toBe(0);
    const again = (await post('/accounting/tax/presets/install').expect(201))
      .body;
    expect(again).toMatchObject({ codes: 0, rates: 0, ledgers: 0 });
    const map = (await get('/accounting/tax/ledger-map').expect(200)).body
      .entries;
    expect(map).toHaveLength(9);
    expect(
      map.filter((e: { treatment: string }) => e.treatment === 'blocked'),
    ).toHaveLength(3);
    const rules = (await get('/accounting/tax/credit-rules').expect(200)).body
      .rules;
    expect(rules).toEqual(
      expect.arrayContaining([
        { rateClass: 'standard', treatment: 'recoverable' },
        { rateClass: 'exempt', treatment: 'blocked' },
      ]),
    );
    codeId = Object.fromEntries(
      (await get('/accounting/tax-codes?limit=50').expect(200)).body.rows.map(
        (c: { code: string; id: string }) => [c.code, c.id],
      ),
    );
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    for (const [p, j] of [
      [customerIn.id, 'ST-A'],
      [customerOut.id, 'ST-B'],
      [vendor.id, 'ST-A'],
    ]) {
      await put(`/accounting/parties/${p}/tax-profile`, {
        jurisdictionCode: j,
      }).expect(200);
    }
  });

  it('posts blocked input tax to the blocked ledger as a cost and stores the treatment', async () => {
    await put('/accounting/tax/credit-rules', {
      rules: [{ rateClass: 'standard', treatment: 'blocked' }],
    }).expect(200);
    const v = (
      await post('/accounting/invoices/purchase', purchase()).expect(201)
    ).body;
    const blocked = await ledgerByCode('TAXBLK-PART-A');
    expect(blocked).toMatchObject({ isSystem: true, nature: 'expense' });
    expect(net(v.lines, blocked.id)).toBe(4500n);
    expect(net(v.lines, (await ledgerByCode('TAXIN-PART-A')).id)).toBe(0n);
    expect(net(v.lines, expense)).toBe(50000n);
    const lines = await taxLines(v.id);
    expect(lines.every((l) => l.recoverable === 'blocked')).toBe(true);
    expect(lines[0].ledgerId).toBe(blocked.id);
    await put('/accounting/tax/credit-rules', {
      rules: [{ rateClass: 'standard', treatment: 'recoverable' }],
    }).expect(200);
    const ok = (
      await post('/accounting/invoices/purchase', purchase()).expect(201)
    ).body;
    expect((await taxLines(ok.id))[0].recoverable).toBe('full');
  });

  it('refuses a component with no mapped ledger instead of guessing one', async () => {
    const code = (
      await post('/accounting/tax-codes', {
        code: 'TAX-EXTRA',
        name: 'Extra',
        kind: 'goods',
        rateClass: 'standard',
      }).expect(201)
    ).body;
    await post('/accounting/tax-rates', {
      taxCodeId: code.id,
      component: 'extra',
      label: 'Extra',
      scope: 'always',
      rateBp: 100,
      effectiveFrom: '2026-01-01',
    }).expect(201);
    const res = await post(
      '/accounting/invoices/sales',
      sale({
        items: [{ ledgerId: income, amountMinor: '1000', taxCodeId: code.id }],
      }),
    ).expect(409);
    expect(JSON.stringify(res.body)).toContain('map it in the tax settings');
    expect(
      (await get('/accounting/vouchers?limit=1&search=').expect(200)).body
        .total,
    ).toBeGreaterThan(0);
  });

  it('checks the ledger nature when mapping, and refuses a tax ledger that is also an item ledger', async () => {
    await put('/accounting/tax/ledger-map', {
      entries: [
        {
          direction: 'output',
          component: 'part-a',
          treatment: 'payable',
          ledgerId: income,
        },
      ],
    }).expect(400);
    const outA = await ledgerByCode('TAXOUT-PART-A');
    await post(
      '/accounting/invoices/sales',
      sale({
        items: [
          {
            ledgerId: outA.id,
            amountMinor: '1000',
            taxCodeId: codeId['TAX-18'],
          },
        ],
      }),
    ).expect(400);
  });

  it('rounds with the tenant mode when set, and the preset mode otherwise, and stores which one', async () => {
    const half = (
      await post('/accounting/tax-codes', {
        code: 'TAX-HALF',
        name: 'Half',
        kind: 'goods',
        rateClass: 'standard',
      }).expect(201)
    ).body;
    await post('/accounting/tax-rates', {
      taxCodeId: half.id,
      component: 'part-a',
      label: 'Central',
      scope: 'always',
      rateBp: 500,
      effectiveFrom: '2026-01-01',
    }).expect(201);
    const item = { ledgerId: income, amountMinor: '10', taxCodeId: half.id };
    const up = (
      await post('/accounting/invoices/sales', sale({ items: [item] })).expect(
        201,
      )
    ).body;
    expect(await taxLines(up.id)).toEqual([
      expect.objectContaining({ amountMinor: '1', roundingMode: 'HALF_UP' }),
    ]);
    await put('/accounting/tax/settings', { roundingMode: 'HALF_EVEN' }).expect(
      200,
    );
    expect(
      (await get('/accounting/tax/settings').expect(200)).body,
    ).toMatchObject({
      roundingMode: 'HALF_EVEN',
      effectiveRoundingMode: 'HALF_EVEN',
    });
    const even = (
      await post('/accounting/invoices/sales', sale({ items: [item] })).expect(
        201,
      )
    ).body;
    expect(await taxLines(even.id)).toEqual([
      expect.objectContaining({ amountMinor: '0', roundingMode: 'HALF_EVEN' }),
    ]);
    expect(
      (
        await post('/accounting/tax/preview', {
          taxCodeId: half.id,
          date: '2026-06-01',
          customerJurisdiction: 'ST-A',
          lines: [{ amountMinor: '10' }],
        }).expect(200)
      ).body.taxMinor,
    ).toBe('0');
  });

  it('lets a member read the policy but not change it', async () => {
    await auth(
      api().get('/api/v1/accounting/tax/ledger-map'),
      memberToken,
    ).expect(200);
    await auth(
      api().get('/api/v1/accounting/tax/credit-rules'),
      memberToken,
    ).expect(200);
    await auth(api().put('/api/v1/accounting/tax/credit-rules'), memberToken)
      .send({ rules: [{ rateClass: 'standard', treatment: 'blocked' }] })
      .expect(403);
    await auth(api().put('/api/v1/accounting/tax/ledger-map'), memberToken)
      .send({
        entries: [
          {
            direction: 'output',
            component: 'part-a',
            treatment: 'payable',
            ledgerId: income,
          },
        ],
      })
      .expect(403);
  });
});
