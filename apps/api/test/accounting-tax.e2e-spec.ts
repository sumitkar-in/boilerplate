import { INestApplication } from '@nestjs/common';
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

describe('Accounting tax codes, rates and preview (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let tenantDb: TenantDbService;
  let token: string;
  let memberToken: string;
  let std: { id: string };
  let customerIn: { id: string };
  let customerOut: { id: string };
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string, t = token) => auth(api().get(`/api/v1${url}`), t);
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object, t = token) =>
    auth(api().put(`/api/v1${url}`), t).send(body);
  const patch = (url: string, body: object, t = token) =>
    auth(api().patch(`/api/v1${url}`), t).send(body);
  const del = (url: string) => auth(api().delete(`/api/v1${url}`));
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
  const preview = (over: Record<string, unknown> = {}) =>
    post('/accounting/tax/preview', {
      taxCodeId: std.id,
      date: '2026-06-01',
      partyId: customerIn.id,
      currency: 'INR',
      lines: [{ amountMinor: '100000' }],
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
    const email = `member-${tenant.slug}@e2e.test`;
    await post('/auth/users', {
      email,
      role: 'member',
      password: 'E2ePassw0rd!Aa1',
    }).expect(201);
    memberToken = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password: 'E2ePassw0rd!Aa1' })
        .expect(201)
    ).body.accessToken;
    await post('/accounting/chart/seed-default').expect(201);
    await auth(api().put('/api/v1/accounting/settings/base-currency'))
      .send({ currency: 'INR' })
      .expect(200);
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
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('installs the sample pack once, flagged as not verified', async () => {
    const first = (await post('/accounting/tax/presets/install').expect(201))
      .body;
    expect(first).toMatchObject({ verified: false, codes: 5, rates: 12 });
    const again = (await post('/accounting/tax/presets/install').expect(201))
      .body;
    expect(again).toMatchObject({ codes: 0, rates: 0 });
    const codes = (await get('/accounting/tax-codes?limit=50').expect(200))
      .body;
    expect(codes.total).toBe(5);
    std = codes.rows.find((c: { code: string }) => c.code === 'TAX-18');
    const rates = (
      await get(`/accounting/tax-rates?taxCodeId=${std.id}`).expect(200)
    ).body;
    expect(rates).toHaveLength(3);
    expect(
      rates.every((r: { verified: boolean }) => r.verified === false),
    ).toBe(true);
  });

  it('needs the company and party jurisdictions before it can calculate', async () => {
    await preview().expect(400); // no company jurisdiction yet
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    // A party with no profile is an unregistered customer, taken to be in the company's own jurisdiction.
    expect((await preview().expect(200)).body.supply).toBe('within');
    await put(`/accounting/parties/${customerIn.id}/tax-profile`, {
      jurisdictionCode: 'st-a',
    }).expect(200);
    await put(`/accounting/parties/${customerOut.id}/tax-profile`, {
      jurisdictionCode: 'ST-B',
    }).expect(200);
    await preview({ partyId: undefined }).expect(400); // neither a party nor a jurisdiction
  });

  it('splits tax into two parts inside the jurisdiction and one integrated part between them', async () => {
    const within = (await preview().expect(200)).body;
    expect(within).toMatchObject({
      supply: 'within',
      verified: false,
      taxMinor: '18000',
      grossMinor: '118000',
    });
    expect(within.lines[0].components).toEqual([
      { component: 'part-a', rateBp: 900, amountMinor: '9000' },
      { component: 'part-b', rateBp: 900, amountMinor: '9000' },
    ]);
    const between = (await preview({ partyId: customerOut.id }).expect(200))
      .body;
    expect(between.supply).toBe('between');
    expect(between.lines[0].components).toEqual([
      { component: 'integrated', rateBp: 1800, amountMinor: '18000' },
    ]);
  });

  it('extracts tax from inclusive prices and keeps odd amounts exact', async () => {
    const inc = (
      await preview({
        priceInclusive: true,
        lines: [{ amountMinor: '118000' }],
      }).expect(200)
    ).body;
    expect(inc).toMatchObject({ baseMinor: '100000', taxMinor: '18000' });
    const odd = (await preview({ lines: [{ amountMinor: '105' }] }).expect(200))
      .body;
    const [a, b] = odd.lines[0].components.map((c: { amountMinor: string }) =>
      BigInt(c.amountMinor),
    );
    expect(a + b).toBe(BigInt(odd.taxMinor));
  });

  it('gives no tax for an exempt code and refuses an inactive or unknown one', async () => {
    const codes = (await get('/accounting/tax-codes?limit=50').expect(200)).body
      .rows;
    const exempt = codes.find((c: { code: string }) => c.code === 'TAX-EXEMPT');
    expect(
      (await preview({ taxCodeId: exempt.id }).expect(200)).body.taxMinor,
    ).toBe('0');
    await preview({ taxCodeId: '00000000-0000-4000-8000-000000000000' }).expect(
      404,
    );
  });

  it('adds rates by date, never by editing: the old rate still applies to earlier dates', async () => {
    await post('/accounting/tax-rates', {
      taxCodeId: std.id,
      component: 'part-a',
      label: 'Central',
      scope: 'within',
      rateBp: 1000,
      effectiveFrom: '2027-01-01',
      source: 'test',
    }).expect(201);
    await post('/accounting/tax-rates', {
      taxCodeId: std.id,
      component: 'part-b',
      label: 'State',
      scope: 'within',
      rateBp: 1000,
      effectiveFrom: '2027-01-01',
    }).expect(201);
    expect(
      (await preview({ date: '2026-12-31' }).expect(200)).body.taxMinor,
    ).toBe('18000');
    const later = (await preview({ date: '2027-01-01' }).expect(200)).body;
    expect(later.taxMinor).toBe('20000');
    // part-a is now verified:false and part-b too; a mixed pack is never reported as verified.
    expect(later.verified).toBe(false);
    await post('/accounting/tax-rates', {
      taxCodeId: std.id,
      component: 'part-a',
      label: 'Central',
      scope: 'within',
      rateBp: 900,
      effectiveFrom: '2027-01-01',
    }).expect(409); // same code, component and date
  });

  it('keeps rates immutable at the database, including TRUNCATE', async () => {
    await expect(raw(sql`UPDATE ac_tax_rates SET rate_bp = 1`)).rejects.toThrow(
      /immutable/,
    );
    await expect(raw(sql`DELETE FROM ac_tax_rates`)).rejects.toThrow(
      /immutable/,
    );
    await expect(raw(sql`TRUNCATE ac_tax_rates`)).rejects.toThrow(
      /immutable|cannot truncate/,
    );
  });

  it('validates and protects tax codes', async () => {
    await post('/accounting/tax-codes', {
      code: 'bad code',
      name: 'x',
      kind: 'goods',
      rateClass: 'standard',
    }).expect(400);
    await post('/accounting/tax-codes', {
      code: 'X1',
      name: 'x',
      kind: 'nope',
      rateClass: 'standard',
    }).expect(400);
    await post('/accounting/tax-codes', {
      code: 'tax-18',
      name: 'dup',
      kind: 'goods',
      rateClass: 'standard',
    }).expect(409);
    const ok = (
      await post('/accounting/tax-codes', {
        code: 'X1',
        name: 'Custom',
        kind: 'service',
        rateClass: 'reduced',
      }).expect(201)
    ).body;
    await patch(`/accounting/tax-codes/${ok.id}`, { code: 'CHANGED' }).expect(
      400,
    );
    await patch(`/accounting/tax-codes/${ok.id}`, {
      name: 'Custom 2',
      isActive: false,
    }).expect(200);
    await preview({ taxCodeId: ok.id }).expect(400); // inactive
    await del(`/accounting/tax-codes/${std.id}`).expect(409); // it has rates
    await del(`/accounting/tax-codes/${ok.id}`).expect(200);
  });

  it('lets members read tax data and preview, but not change it', async () => {
    await get('/accounting/tax-codes', memberToken).expect(200);
    await get('/accounting/tax-rates', memberToken).expect(200);
    await get('/accounting/tax/settings', memberToken).expect(200);
    await post(
      '/accounting/tax/preview',
      {
        taxCodeId: std.id,
        date: '2026-06-01',
        customerJurisdiction: 'ST-B',
        lines: [{ amountMinor: '100' }],
      },
      memberToken,
    ).expect(200);
    await post(
      '/accounting/tax-codes',
      { code: 'M1', name: 'x', kind: 'goods', rateClass: 'zero' },
      memberToken,
    ).expect(403);
    await post(
      '/accounting/tax-rates',
      {
        taxCodeId: std.id,
        component: 'x',
        label: 'x',
        scope: 'always',
        rateBp: 1,
        effectiveFrom: '2030-01-01',
      },
      memberToken,
    ).expect(403);
    await put(
      '/accounting/tax/settings',
      { scheme: 'group' },
      memberToken,
    ).expect(403);
    await put(
      `/accounting/parties/${customerIn.id}/tax-profile`,
      { jurisdictionCode: 'ST-Z' },
      memberToken,
    ).expect(403);
    await post('/accounting/tax/presets/install', {}, memberToken).expect(403);
  });

  it('registers a branch for GST and taxes its documents from its own state', async () => {
    await put('/accounting/tax/settings', {
      country: 'IN',
      jurisdictionCode: '29',
    }).expect(200);
    const branch = { code: 'MH', name: 'Mumbai', jurisdictionCode: '27' };
    // wrong shape, then a GSTIN of another state, then an unknown state
    await post('/org/branches', {
      ...branch,
      taxRegistrationRef: 'ABC',
    }).expect(400);
    await post('/org/branches', {
      ...branch,
      taxRegistrationRef: '29ABCDE1234F1Z5',
    }).expect(400);
    await post('/org/branches', { ...branch, jurisdictionCode: 'ZZ' }).expect(
      400,
    );
    const mh = (
      await post('/org/branches', {
        ...branch,
        taxRegistrationRef: '27ABCDE1234F1Z5',
      }).expect(201)
    ).body;
    await patch(`/org/branches/${mh.id}`, { jurisdictionCode: '29' }).expect(
      400,
    );

    const supply = async (branchId: string | undefined) =>
      (
        await preview({
          partyId: undefined,
          customerJurisdiction: '27',
          branchId,
        }).expect(200)
      ).body.supply;
    expect(await supply(mh.id)).toBe('within');
    // Two branches and none chosen: the company's own state applies.
    expect(await supply(undefined)).toBe('between');
  });
});
