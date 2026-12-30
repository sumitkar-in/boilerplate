import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { LedgerVerifyService } from '../src/modules/accounting/ledger-verify.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

type Line = { ledgerId: string; debitMinor: string; creditMinor: string };

describe('Tax on invoices and expenses (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let tenantDb: TenantDbService;
  let token: string;
  let memberToken: string;
  let income: string;
  let expense: string;
  let cash: string;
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
  const raw = async (q: ReturnType<typeof sql>) => {
    try {
      return await tenantDb.withTenantDb(
        { id: tenant.tenantId, schemaName: tenant.schemaName },
        (db) => db.execute(q),
      );
    } catch (e) {
      const cause = (e as { cause?: Error }).cause;
      if (cause) throw cause;
      throw e;
    }
  };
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
    tenantDb = app.get(TenantDbService);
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
    await post('/accounting/tax/presets/install').expect(201);
    codeId = Object.fromEntries(
      (await get('/accounting/tax-codes?limit=50').expect(200)).body.rows.map(
        (c: { code: string; id: string }) => [c.code, c.id],
      ),
    );
    income = await ledger('INC-1', 'income', 'Sales');
    expense = await ledger('EXP-1', 'expense', 'Operating Expenses');
    cash = await ledger('CASH-1', 'asset', 'Cash');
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
    // Whatever these tests posted, the nightly check must find nothing wrong.
    expect(
      await new LedgerVerifyService(
        app.get(TenantDbService, { strict: false }),
        app.get(AuditLogService, { strict: false }),
      ).verify(tenant),
    ).toEqual([]);
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('needs the company jurisdiction and the party profile before it will tax a document', async () => {
    await post('/accounting/invoices/sales', sale()).expect(400); // no company jurisdiction
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    await post('/accounting/invoices/purchase', {
      partyId: vendor.id,
      billNo: `V-${randomUUID().slice(0, 6)}`,
      date: '2026-06-02',
      currency: 'INR',
      idempotencyKey: key(),
      items: [
        {
          ledgerId: expense,
          amountMinor: '50000',
          taxCodeId: codeId['TAX-18'],
        },
      ],
    }).expect(400); // a supplier with no profile still needs one
    for (const [p, j] of [
      [customerIn.id, 'ST-A'],
      [customerOut.id, 'ST-B'],
      [vendor.id, 'ST-A'],
    ]) {
      await put(`/accounting/parties/${p}/tax-profile`, {
        jurisdictionCode: j,
      }).expect(200);
    }
    expect(
      (await get('/accounting/vouchers?limit=5').expect(200)).body.total,
    ).toBe(0); // nothing half-posted
  });

  it('posts a sales invoice with two output parts inside the jurisdiction', async () => {
    const v = (await post('/accounting/invoices/sales', sale()).expect(201))
      .body;
    expect(v.totalMinor).toBe('118000');
    expect(v.bills[0].amountMinor).toBe('118000');
    const a = await ledgerByCode('TAXOUT-PART-A');
    const b = await ledgerByCode('TAXOUT-PART-B');
    expect(a).toMatchObject({ isSystem: true, nature: 'liability' });
    expect(net(v.lines, a.id)).toBe(-9000n);
    expect(net(v.lines, b.id)).toBe(-9000n);
    expect(net(v.lines, income)).toBe(-100000n);
    expect(net(v.lines, customerIn.receivableLedgerId)).toBe(118000n);
    const lines = (
      await get(`/accounting/tax/lines?voucherId=${v.id}`).expect(200)
    ).body;
    expect(
      lines.map(
        (l: {
          component: string;
          amountMinor: string;
          direction: string;
          supply: string;
        }) => [l.component, l.amountMinor, l.direction, l.supply],
      ),
    ).toEqual([
      ['part-a', '9000', 'output', 'within'],
      ['part-b', '9000', 'output', 'within'],
    ]);
    expect(lines[0]).toMatchObject({
      baseMinor: '100000',
      rateBp: 900,
      recoverable: 'none',
      currency: 'INR',
    });
  });

  it('posts one integrated part for a customer in another jurisdiction', async () => {
    const v = (
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: customerOut.id }),
      ).expect(201)
    ).body;
    const i = await ledgerByCode('TAXOUT-INTEGRATED');
    expect(net(v.lines, i.id)).toBe(-18000n);
    expect(v.totalMinor).toBe('118000');
  });

  it('treats a sale to a party with no tax profile as a local walk-in', async () => {
    const walkIn = (
      await post('/accounting/parties', {
        code: 'C-WALK',
        name: 'Unregistered',
        kind: 'customer',
      }).expect(201)
    ).body;
    const v = (
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: walkIn.id }),
      ).expect(201)
    ).body;
    const lines = (
      await get(`/accounting/tax/lines?voucherId=${v.id}`).expect(200)
    ).body as Array<{ supply: string }>;
    expect(lines.map((l) => l.supply)).toEqual(['within', 'within']);
    expect(v.totalMinor).toBe('118000');
  });

  it('lets an explicit place of supply override the party profile and the walk-in default', async () => {
    const v = (
      await post(
        '/accounting/invoices/sales',
        sale({ partyId: customerIn.id, counterpartyJurisdiction: 'ST-B' }),
      ).expect(201)
    ).body;
    const i = await ledgerByCode('TAXOUT-INTEGRATED');
    expect(net(v.lines, i.id)).toBe(-18000n);
  });

  it('refuses an explicit place of supply that is not on the chosen country list', async () => {
    // The settings endpoint will not accept a country while a free-text code is saved, so set it directly.
    await raw(sql`UPDATE ac_tax_settings SET country = 'IN'`);
    try {
      const res = await post(
        '/accounting/invoices/sales',
        sale({ counterpartyJurisdiction: 'ST-B' }),
      ).expect(400);
      expect(JSON.stringify(res.body)).toMatch(
        /not a state or union territory/,
      );
      // The same request is fine once no country is chosen, so the check, not the data, is what refused it.
    } finally {
      await raw(sql`UPDATE ac_tax_settings SET country = NULL`);
    }
    await post(
      '/accounting/invoices/sales',
      sale({ counterpartyJurisdiction: 'ST-B' }),
    ).expect(201);
  });

  it('extracts tax from inclusive prices and keeps the invoice total as entered', async () => {
    const v = (
      await post(
        '/accounting/invoices/sales',
        sale({
          priceInclusive: true,
          items: [
            {
              ledgerId: income,
              amountMinor: '118000',
              taxCodeId: codeId['TAX-18'],
            },
          ],
        }),
      ).expect(201)
    ).body;
    expect(v.totalMinor).toBe('118000');
    expect(net(v.lines, income)).toBe(-100000n);
  });

  it('mixes taxed, untaxed and zero-rated items', async () => {
    const v = (
      await post(
        '/accounting/invoices/sales',
        sale({
          items: [
            {
              ledgerId: income,
              amountMinor: '100000',
              taxCodeId: codeId['TAX-18'],
            },
            { ledgerId: income, amountMinor: '5000' },
            {
              ledgerId: income,
              amountMinor: '7000',
              taxCodeId: codeId['TAX-0'],
            },
          ],
        }),
      ).expect(201)
    ).body;
    expect(v.totalMinor).toBe('130000'); // 112000 + 18000 tax
    const lines = (
      await get(`/accounting/tax/lines?voucherId=${v.id}`).expect(200)
    ).body;
    expect(
      lines
        .filter((l: { itemNo: number }) => l.itemNo === 3)
        .every((l: { amountMinor: string }) => l.amountMinor === '0'),
    ).toBe(true);
  });

  it('posts input tax on a purchase invoice and on an expense paid now', async () => {
    const p = (
      await post('/accounting/invoices/purchase', {
        partyId: vendor.id,
        billNo: `V-${randomUUID().slice(0, 6)}`,
        date: '2026-06-02',
        currency: 'INR',
        idempotencyKey: key(),
        items: [
          {
            ledgerId: expense,
            amountMinor: '50000',
            taxCodeId: codeId['TAX-18'],
          },
        ],
      }).expect(201)
    ).body;
    expect(p.totalMinor).toBe('59000');
    const inA = await ledgerByCode('TAXIN-PART-A');
    expect(inA).toMatchObject({ isSystem: true, nature: 'asset' });
    expect(net(p.lines, inA.id)).toBe(4500n);
    const lines = (
      await get(`/accounting/tax/lines?voucherId=${p.id}`).expect(200)
    ).body;
    expect(lines[0]).toMatchObject({ direction: 'input', recoverable: 'full' });

    const e = (
      await post('/accounting/expenses', {
        date: '2026-06-03',
        currency: 'INR',
        idempotencyKey: key(),
        paidFromLedgerId: cash,
        counterpartyJurisdiction: 'ST-B',
        items: [
          {
            ledgerId: expense,
            amountMinor: '10000',
            taxCodeId: codeId['TAX-18'],
          },
        ],
      }).expect(201)
    ).body;
    expect(e.totalMinor).toBe('11800');
    expect(net(e.lines, cash)).toBe(-11800n);
    expect(net(e.lines, (await ledgerByCode('TAXIN-INTEGRATED')).id)).toBe(
      1800n,
    );
    await post('/accounting/expenses', {
      date: '2026-06-03',
      currency: 'INR',
      idempotencyKey: key(),
      paidFromLedgerId: cash,
      items: [
        {
          ledgerId: expense,
          amountMinor: '10000',
          taxCodeId: codeId['TAX-18'],
        },
      ],
    }).expect(400); // no party and no counterpartyJurisdiction
  });

  it('refuses unknown, inactive or rate-less tax codes without posting', async () => {
    await post(
      '/accounting/invoices/sales',
      sale({
        items: [
          { ledgerId: income, amountMinor: '1000', taxCodeId: randomUUID() },
        ],
      }),
    ).expect(400);
    await post(
      '/accounting/invoices/sales',
      sale({ date: '2010-01-01' }),
    ).expect(409); // no rate in force yet
    const inactive = (
      await post('/accounting/tax-codes', {
        code: 'OFF',
        name: 'Off',
        kind: 'goods',
        rateClass: 'standard',
      }).expect(201)
    ).body;
    await auth(api().patch(`/api/v1/accounting/tax-codes/${inactive.id}`))
      .send({ isActive: false })
      .expect(200);
    await post(
      '/accounting/invoices/sales',
      sale({
        items: [
          { ledgerId: income, amountMinor: '1000', taxCodeId: inactive.id },
        ],
      }),
    ).expect(400);
  });

  it('replays the same request and refuses the same key with different tax', async () => {
    const body = sale();
    const first = (await post('/accounting/invoices/sales', body).expect(201))
      .body;
    const again = (await post('/accounting/invoices/sales', body).expect(201))
      .body;
    expect(again).toMatchObject({ id: first.id, replayed: true });
    const other = {
      ...body,
      items: [
        { ledgerId: income, amountMinor: '100000', taxCodeId: codeId['TAX-5'] },
      ],
    };
    await post('/accounting/invoices/sales', other).expect(409);
    await post('/accounting/invoices/sales', {
      ...body,
      priceInclusive: true,
    }).expect(409);
  });

  it('lets a member post a taxed invoice, and reverses one like any voucher', async () => {
    const v = (
      await post('/accounting/invoices/sales', sale(), memberToken).expect(201)
    ).body;
    await post(
      `/accounting/vouchers/${v.id}/reverse`,
      { idempotencyKey: key() },
      memberToken,
    ).expect(403);
    const rev = (
      await post(`/accounting/vouchers/${v.id}/reverse`, {
        idempotencyKey: key(),
      }).expect(201)
    ).body;
    expect(rev.reversalOfId).toBe(v.id);
    expect(
      (await get(`/accounting/tax/lines?voucherId=${rev.id}`).expect(200)).body,
    ).toHaveLength(0);
  });

  it('keeps tax lines immutable and checks they add up to the voucher at commit', async () => {
    await expect(
      raw(sql`UPDATE ac_tax_lines SET amount_minor = 1`),
    ).rejects.toThrow(/immutable/);
    await expect(raw(sql`DELETE FROM ac_tax_lines`)).rejects.toThrow(
      /immutable/,
    );
    await expect(raw(sql`TRUNCATE ac_tax_lines`)).rejects.toThrow(
      /immutable|cannot truncate/,
    );
    // A tax line whose amount disagrees with the voucher lines on its ledger is refused when the transaction commits.
    await expect(
      raw(sql`INSERT INTO ac_tax_lines (voucher_id, item_no, tax_code_id, rate_id, component, label, rate_bp, supply, direction, recoverable, base_minor, amount_minor, currency, ledger_id)
              SELECT voucher_id, 99, tax_code_id, rate_id, component, label, rate_bp, supply, direction, recoverable, base_minor, amount_minor + 1, currency, ledger_id
              FROM ac_tax_lines LIMIT 1`),
    ).rejects.toThrow(/do not add up/);
  });

  it('locks the company jurisdiction once tax is posted but still lets inclusive pricing change', async () => {
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-X' }).expect(
      400,
    );
    await put('/accounting/tax/settings', {
      priceInclusiveDefault: true,
    }).expect(200);
    expect(
      (await get('/accounting/tax/settings').expect(200)).body.jurisdictionCode,
    ).toBe('ST-A');
  });
});
