import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { TenantDbService } from '../src/core/database/tenant-db.service';
import { SeriesService } from '../src/modules/accounting/series.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting voucher types and series (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let series: SeriesService;
  let tenantDb: TenantDbService;
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
  const patch = (url: string, body: object) =>
    auth(api().patch(`/api/v1${url}`)).send(body);
  const del = (url: string) => auth(api().delete(`/api/v1${url}`));
  const ctx = () => ({ id: tenant.tenantId, schemaName: tenant.schemaName });
  const issue = (id: string, date: string) =>
    tenantDb.withTenantDb(ctx(), (db) =>
      db.transaction((tx) => series.issueNumber(tx, id, date)),
    );

  beforeAll(async () => {
    app = await createTestApp();
    series = app.get(SeriesService);
    tenantDb = app.get(TenantDbService);
    tenant = await provisionTestTenant({ features: ['accounting'] });
    const login = await api()
      .post('/api/v1/auth/login')
      .set('x-tenant-id', tenant.slug)
      .send({ email: tenant.ownerEmail, password: tenant.ownerPassword })
      .expect(201);
    token = login.body.accessToken;
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const typeByCode = async (code: string) =>
    (
      await get(`/accounting/voucher-types?search=${code}`).expect(200)
    ).body.rows.find((t: { code: string }) => t.code === code);
  const seriesOf = async (typeId: string) =>
    (
      await get(
        `/accounting/series?filters=${encodeURIComponent(JSON.stringify([{ field: 'voucherTypeId', operator: 'equals', value: typeId }]))}`,
      ).expect(200)
    ).body.rows;

  it('installs default voucher types with one default series each, repeatably', async () => {
    const first = await post('/accounting/voucher-types/seed-default').expect(
      201,
    );
    expect(first.body).toEqual({ typesCreated: 10, seriesCreated: 10 });
    const again = await post('/accounting/voucher-types/seed-default').expect(
      201,
    );
    expect(again.body).toEqual({ typesCreated: 0, seriesCreated: 0 });
    const jv = await typeByCode('JV');
    expect(jv).toMatchObject({ kind: 'journal', isSystem: true });
    const rows = await seriesOf(jv.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      isDefault: true,
      resetPolicy: 'fiscal-year',
    });
  });

  it('protects system voucher types and validates input', async () => {
    const jv = await typeByCode('JV');
    await patch(`/accounting/voucher-types/${jv.id}`, {
      kind: 'payment',
    }).expect(409);
    await patch(`/accounting/voucher-types/${jv.id}`, { code: 'XX' }).expect(
      409,
    );
    await patch(`/accounting/voucher-types/${jv.id}`, {
      name: 'Journal',
    }).expect(200);
    await del(`/accounting/voucher-types/${jv.id}`).expect(409);
    await post('/accounting/voucher-types', {
      code: 'bad code',
      name: 'x',
      kind: 'journal',
    }).expect(400);
    await post('/accounting/voucher-types', {
      code: 'ZZ',
      name: 'x',
      kind: 'nonsense',
    }).expect(400);
    await post('/accounting/voucher-types', {
      code: 'ZZ',
      name: 'x',
      kind: 'journal',
      isSystem: true,
    }).expect(400);
    await post('/accounting/voucher-types', {
      code: 'jv',
      name: 'dup',
      kind: 'journal',
    }).expect(409);
  });

  it('lets a custom type change kind only while it has no series, and delete only then', async () => {
    const t = (
      await post('/accounting/voucher-types', {
        code: 'ADJ',
        name: 'Adjustment',
        kind: 'journal',
      }).expect(201)
    ).body;
    expect(
      (
        await post('/accounting/series', {
          voucherTypeId: t.id,
          code: 'ADJ-1',
          name: 'Adj',
          prefixTemplate: 'ADJ/{PERIOD}/',
        }).expect(201)
      ).body.isDefault,
    ).toBe(true);
    await patch(`/accounting/voucher-types/${t.id}`, {
      kind: 'payment',
    }).expect(409);
    await del(`/accounting/voucher-types/${t.id}`).expect(409); // series FK
  });

  it('validates series rules', async () => {
    const pv = await typeByCode('PV');
    const base = { voucherTypeId: pv.id, name: 'Extra', code: 'PV-X' };
    await post('/accounting/series', { ...base, prefixTemplate: 'PV-' }).expect(
      400,
    ); // resets but no {PERIOD}
    await post('/accounting/series', {
      ...base,
      prefixTemplate: 'PV {PERIOD}',
    }).expect(400);
    await post('/accounting/series', {
      ...base,
      prefixTemplate: 'PV/{PERIOD}/',
      padding: 13,
    }).expect(400);
    await post('/accounting/series', {
      ...base,
      prefixTemplate: 'PV/{PERIOD}/',
      resetPolicy: 'weekly',
    }).expect(400);
    await post('/accounting/series', {
      ...base,
      voucherTypeId: '00000000-0000-4000-8000-000000000000',
      prefixTemplate: 'PV/{PERIOD}/',
    }).expect(404);
    await post('/accounting/series', {
      ...base,
      code: 'pv',
      prefixTemplate: 'PV/{PERIOD}/',
    }).expect(409); // case-insensitive code
    await post('/accounting/series', {
      ...base,
      prefixTemplate: 'PV-',
      resetPolicy: 'never',
    }).expect(201);
  });

  it('keeps exactly one default series per type', async () => {
    const rv = await typeByCode('RV');
    const original = (await seriesOf(rv.id))[0];
    const second = (
      await post('/accounting/series', {
        voucherTypeId: rv.id,
        code: 'RV-B',
        name: 'B',
        prefixTemplate: 'RVB/{PERIOD}/',
        isDefault: true,
      }).expect(201)
    ).body;
    const rows = await seriesOf(rv.id);
    expect(
      rows
        .filter((r: { isDefault: boolean }) => r.isDefault)
        .map((r: { id: string }) => r.id),
    ).toEqual([second.id]);
    await patch(`/accounting/series/${second.id}`, { isDefault: false }).expect(
      400,
    );
    await patch(`/accounting/series/${original.id}`, {
      isDefault: true,
    }).expect(200);
    expect(
      (await seriesOf(rv.id)).filter(
        (r: { isDefault: boolean }) => r.isDefault,
      ),
    ).toHaveLength(1);
  });

  it('issues gapless numbers per fiscal period, formatted from the template', async () => {
    const s = (
      await post('/accounting/series', {
        voucherTypeId: (await typeByCode('CV')).id,
        code: 'CV-T',
        name: 'T',
        prefixTemplate: 'CV/{PERIOD}/',
        padding: 4,
      }).expect(201)
    ).body;
    expect(
      (
        await get(`/accounting/series/${s.id}/preview?date=2026-04-01`).expect(
          200,
        )
      ).body,
    ).toMatchObject({ periodKey: '2026-27', next: 'CV/2026-27/0001' });
    expect((await issue(s.id, '2026-04-01')).formatted).toBe('CV/2026-27/0001');
    expect((await issue(s.id, '2026-11-30')).formatted).toBe('CV/2026-27/0002');
    expect((await issue(s.id, '2027-03-31')).formatted).toBe('CV/2026-27/0003');
    expect((await issue(s.id, '2027-04-01')).formatted).toBe('CV/2027-28/0001'); // resets
    expect((await issue(s.id, '2026-05-01')).formatted).toBe('CV/2026-27/0004'); // back-dated stays in its own period
    // preview never consumes
    await get(`/accounting/series/${s.id}/preview?date=2026-05-01`).expect(200);
    expect(
      (await get(`/accounting/series/${s.id}/preview?date=2026-05-01`)).body
        .next,
    ).toBe('CV/2026-27/0005');
    await get(`/accounting/series/${s.id}/preview?date=2026-02-30`).expect(400);
    await get(`/accounting/series/${s.id}/preview`).expect(400);
  });

  it('hands a number back when the posting transaction rolls back', async () => {
    const s = (
      await post('/accounting/series', {
        voucherTypeId: (await typeByCode('SI')).id,
        code: 'SI-T',
        name: 'T',
        prefixTemplate: 'SI/{PERIOD}/',
      }).expect(201)
    ).body;
    await expect(
      tenantDb.withTenantDb(ctx(), (db) =>
        db.transaction(async (tx) => {
          await series.issueNumber(tx, s.id, '2026-06-01');
          throw new Error('posting failed');
        }),
      ),
    ).rejects.toThrow('posting failed');
    expect((await issue(s.id, '2026-06-01')).formatted).toBe(
      'SI/2026-27/00001',
    );
  });

  it('issues unique consecutive numbers under concurrency', async () => {
    const s = (
      await post('/accounting/series', {
        voucherTypeId: (await typeByCode('PI')).id,
        code: 'PI-T',
        name: 'T',
        prefixTemplate: 'PI/{PERIOD}/',
        padding: 0,
      }).expect(201)
    ).body;
    const got = await Promise.all(
      Array.from({ length: 15 }, () => issue(s.id, '2026-07-01')),
    );
    expect(got.map((g) => Number(g.value)).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 15 }, (_, i) => i + 1),
    );
  });

  it('locks the numbering format once numbers are issued, and refuses to delete or issue on inactive series', async () => {
    const s = (
      await post('/accounting/series', {
        voucherTypeId: (await typeByCode('CN')).id,
        code: 'CN-T',
        name: 'T',
        prefixTemplate: 'CN/{PERIOD}/',
      }).expect(201)
    ).body;
    await patch(`/accounting/series/${s.id}`, {
      padding: 7,
      name: 'Renamed',
    }).expect(200); // nothing issued yet
    await issue(s.id, '2026-06-01');
    await patch(`/accounting/series/${s.id}`, { padding: 3 }).expect(409);
    await patch(`/accounting/series/${s.id}`, {
      prefixTemplate: 'X/{PERIOD}/',
    }).expect(409);
    await patch(`/accounting/series/${s.id}`, {
      name: 'Still renamable',
    }).expect(200);
    await del(`/accounting/series/${s.id}`).expect(409);
    await patch(`/accounting/series/${s.id}`, { isActive: false }).expect(200);
    await expect(issue(s.id, '2026-06-01')).rejects.toThrow('inactive');
    const unused = (
      await post('/accounting/series', {
        voucherTypeId: (await typeByCode('DN')).id,
        code: 'DN-T',
        name: 'T',
        prefixTemplate: 'DN/{PERIOD}/',
      }).expect(201)
    ).body;
    await del(`/accounting/series/${unused.id}`).expect(200);
  });
});
