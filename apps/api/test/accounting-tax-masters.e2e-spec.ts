import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AccountingCsvProcessor } from '../src/modules/accounting/jobs/accounting-csv.processor';
import { CostCentresService } from '../src/modules/accounting/cost-centres.service';
import { PartiesService } from '../src/modules/accounting/parties.service';
import {
  HsnCodesService,
  UqcService,
} from '../src/modules/accounting/tax-masters.service';
import type {
  AccountingCsvExportResult,
  AccountingCsvImportResult,
} from '../src/modules/accounting/jobs/accounting-csv.types';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Retired rates, HSN and SAC, UQC and their CSV (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let memberToken: string;
  let processor: AccountingCsvProcessor;
  let std: { id: string };
  let partyId: string;
  const uploaded: Array<{ path: string; content: Buffer }> = [];
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test, t = token) =>
    r.set('Authorization', `Bearer ${t}`);
  const get = (url: string, t = token) => auth(api().get(`/api/v1${url}`), t);
  const post = (url: string, body: object = {}, t = token) =>
    auth(api().post(`/api/v1${url}`), t).send(body);
  const put = (url: string, body: object) =>
    auth(api().put(`/api/v1${url}`)).send(body);
  const job = (name: string, data: object) =>
    ({
      name,
      id: '1',
      data: {
        tenant: {
          tenantId: tenant.tenantId,
          tenantSlug: tenant.slug,
          schemaName: tenant.schemaName,
          userId: '00000000-0000-4000-8000-000000000001',
        },
        ...data,
      },
      updateProgress: jest.fn(),
    }) as never;
  const importCsv = (resource: string, csv: string) =>
    processor.process(
      job('import', { resource, csv }),
    ) as Promise<AccountingCsvImportResult>;
  const preview = (date: string) =>
    post('/accounting/tax/preview', {
      taxCodeId: std.id,
      date,
      partyId,
      currency: 'INR',
      lines: [{ amountMinor: '100000' }],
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
    await put('/accounting/settings/base-currency', { currency: 'INR' });
    await post('/accounting/tax/presets/install').expect(201);
    std = (
      await get('/accounting/tax-codes?limit=50').expect(200)
    ).body.rows.find((c: { code: string }) => c.code === 'TAX-18');
    await put('/accounting/tax/settings', { jurisdictionCode: 'ST-A' }).expect(
      200,
    );
    partyId = (
      await post('/accounting/parties', {
        code: 'C1',
        name: 'Local',
        kind: 'customer',
      }).expect(201)
    ).body.id;
    await put(`/accounting/parties/${partyId}/tax-profile`, {
      jurisdictionCode: 'st-a',
    }).expect(200);
    const storage = {
      uploadFile: (a: { path: string; content: Buffer }) => {
        uploaded.push(a);
        return Promise.resolve({ key: a.path });
      },
    };
    processor = new AccountingCsvProcessor(
      {} as never,
      app.get(PartiesService),
      storage as never,
      app.get(CostCentresService, { strict: false }),
      {} as never,
      app.get(HsnCodesService),
      app.get(UqcService),
    );
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('retires a rate from a date and leaves earlier documents alone', async () => {
    await preview('2026-12-31').expect(200);
    const rates = (
      await get(`/accounting/tax-rates?taxCodeId=${std.id}`).expect(200)
    ).body as Array<{ component: string }>;
    const components = [...new Set(rates.map((r) => r.component))];
    // Nothing in force on the date, so nothing to retire.
    await post('/accounting/tax-rates/retire', {
      taxCodeId: std.id,
      component: components[0],
      effectiveFrom: '2000-01-01',
    }).expect(409);
    for (const component of components)
      await post('/accounting/tax-rates/retire', {
        taxCodeId: std.id,
        component,
        effectiveFrom: '2027-01-01',
        source: 'Notification 1/2027',
      }).expect(200);
    await preview('2026-12-31').expect(200);
    await preview('2027-01-01').expect(409);
    // The same day twice is refused; history is kept, not edited.
    await post('/accounting/tax-rates/retire', {
      taxCodeId: std.id,
      component: components[0],
      effectiveFrom: '2027-01-01',
    }).expect(409);
    const after = (
      await get(`/accounting/tax-rates?taxCodeId=${std.id}`).expect(200)
    ).body as Array<{ retired: boolean }>;
    expect(after.filter((r) => r.retired)).toHaveLength(components.length);
    // A later dated rate brings the code back.
    await post('/accounting/tax-rates', {
      taxCodeId: std.id,
      component: components[0],
      label: 'Back',
      scope: 'within',
      rateBp: 900,
      effectiveFrom: '2027-06-01',
    }).expect(201);
  });

  it('keeps HSN and SAC codes, one per kind and code', async () => {
    const made = (
      await post('/accounting/hsn-codes', {
        kind: 'hsn',
        code: '1006',
        description: 'Rice',
        taxCodeId: std.id,
      }).expect(201)
    ).body;
    await post('/accounting/hsn-codes', {
      kind: 'sac',
      code: '1006',
      description: 'Same digits, services',
    }).expect(201);
    await post('/accounting/hsn-codes', {
      kind: 'hsn',
      code: '1006',
      description: 'Again',
    }).expect(409);
    await post('/accounting/hsn-codes', {
      kind: 'hsn',
      code: 'AB',
      description: 'Bad',
    }).expect(400);
    await auth(api().patch(`/api/v1/accounting/hsn-codes/${made.id}`))
      .send({ description: 'Rice, milled', isActive: false })
      .expect(200);
    const list = (await get('/accounting/hsn-codes?search=rice').expect(200))
      .body;
    expect(list.total).toBe(1);
  });

  it('installs the unit quantity codes once and lets members read but not add', async () => {
    const first = (await post('/accounting/uqc/presets/install').expect(200))
      .body;
    expect(first.created).toBeGreaterThan(40);
    expect(first.verified).toBe(false);
    expect(
      (await post('/accounting/uqc/presets/install').expect(200)).body.created,
    ).toBe(0);
    await get('/accounting/uqc?search=KGS', memberToken).expect(200);
    await post(
      '/accounting/uqc',
      { code: 'ABC', name: 'x' },
      memberToken,
    ).expect(403);
    await post('/accounting/uqc', { code: 'kgs', name: 'x' }).expect(400);
  });

  it('imports HSN and SAC rows in bulk, skipping what exists and naming bad rows', async () => {
    const result = await importCsv(
      'hsn-codes',
      [
        'kind,code,description,taxCode,isActive',
        'hsn,0101,Live horses,TAX-18,true',
        'hsn,1006,Rice again,,',
        'sac,9983,Other professional services,,',
        'hsn,XX,Bad code,,',
        'hsn,0202,Meat,NO-SUCH,',
      ].join('\n'),
    );
    expect(result).toMatchObject({
      rowsRead: 5,
      created: 2,
      existing: 1,
      skipped: 2,
    });
    expect(result.errors.map((e) => e.line).sort()).toEqual([5, 6]);
    expect(
      (await get('/accounting/hsn-codes?limit=50').expect(200)).body.total,
    ).toBe(4);
  });

  it('imports and exports unit quantity codes', async () => {
    const result = await importCsv(
      'uqc',
      ['code,name', 'KGS,Kilograms again', 'ZZZ,Test unit', 'bad code,x'].join(
        '\n',
      ),
    );
    expect(result).toMatchObject({ created: 1, existing: 1, skipped: 1 });
    const out = (await processor.process(
      job('export', { resource: 'uqc', query: { search: 'ZZZ' } }),
    )) as AccountingCsvExportResult;
    expect(out.rowCount).toBe(1);
    expect(uploaded.at(-1)!.content.toString()).toContain('ZZZ');
  });
});
