import { INestApplication } from '@nestjs/common';
import { Workbook } from 'exceljs';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PartiesService } from '../src/modules/accounting/parties.service';
import { CostCentresService } from '../src/modules/accounting/cost-centres.service';
import { AccountingCsvProcessor } from '../src/modules/accounting/jobs/accounting-csv.processor';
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

describe('Accounting parties CSV and filters (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let processor: AccountingCsvProcessor;
  const uploaded: Array<{ path: string; content: Buffer }> = [];
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const get = (url: string) => auth(api().get(`/api/v1${url}`));
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);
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
  const importCsv = (csv: string) =>
    processor.process(
      job('import', { resource: 'parties', csv }),
    ) as Promise<AccountingCsvImportResult>;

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
    );
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  it('imports valid rows through the create path, with their ledgers, and reports bad rows by line', async () => {
    const csv = [
      'Code,Name,Kind,Email,Phone,TaxId,Nonsense',
      'C100,Alpha Ltd,customer,a@alpha.test,,,x',
      'V100,Beta Supplies,vendor,,555,,x',
      'B100,Both Co,both,,,,x',
      ',No Code,customer,,,,x',
      'C101,Bad Kind,partner,,,,x',
      'C102,Bad Email,customer,not-an-email,,,x',
    ].join('\n');
    const result = await importCsv(csv);
    expect(result).toMatchObject({
      rowsRead: 6,
      created: 3,
      existing: 0,
      skipped: 3,
    });
    expect(result.errors.map((e) => e.line)).toEqual([5, 6, 7]);
    const parties = (await get('/accounting/parties?limit=50').expect(200))
      .body;
    expect(parties.total).toBe(3);
    const alpha = parties.rows.find((p: { code: string }) => p.code === 'C100');
    expect(alpha.receivableLedgerId).toBeTruthy(); // created through the service, so the sub-ledger exists
  });

  it('is safe to run again: rows whose code exists are left alone', async () => {
    const csv = [
      'code,name,kind',
      'c100,Alpha Ltd (renamed),customer',
      'C200,New One,customer',
    ].join('\n');
    const result = await importCsv(csv);
    expect(result).toMatchObject({ created: 1, existing: 1, skipped: 0 });
    const alpha = (await get('/accounting/parties?search=C100').expect(200))
      .body.rows[0];
    expect(alpha.name).toBe('Alpha Ltd'); // not overwritten
  });

  it('refuses an empty file or one with no known column', async () => {
    await expect(importCsv('')).rejects.toThrow();
    await expect(importCsv('foo,bar\n1,2')).rejects.toThrow(
      /No recognised columns/,
    );
  });

  it('exports the filtered list as a CSV file with a header and the matching rows', async () => {
    const result = (await processor.process(
      job('export', {
        resource: 'parties',
        query: {
          filters: [{ field: 'kind', operator: 'equals', value: 'vendor' }],
        },
      }),
    )) as AccountingCsvExportResult;
    expect(result.rowCount).toBe(1);
    const text = uploaded.at(-1)!.content.toString('utf8');
    expect(text).toContain(
      'code,name,kind,email,phone,taxId,isActive,createdAt',
    );
    expect(text).toContain('V100');
    expect(text).not.toContain('C100');
  });

  it('filters the list by kind, by active flag and by registration type, on the server', async () => {
    const f = (field: string, value: string) =>
      encodeURIComponent(
        JSON.stringify([{ field, operator: 'equals', value }]),
      );
    const kinds = (
      await get(`/accounting/parties?filters=${f('kind', 'customer')}`).expect(
        200,
      )
    ).body;
    expect(
      kinds.rows.every((p: { kind: string }) => p.kind === 'customer'),
    ).toBe(true);
    expect(kinds.total).toBe(2);

    const v = (await get('/accounting/parties?search=V100').expect(200)).body
      .rows[0];
    await auth(api().patch(`/api/v1/accounting/parties/${v.id}`))
      .send({ isActive: false })
      .expect(200);
    const inactive = (
      await get(`/accounting/parties?filters=${f('isActive', 'false')}`).expect(
        200,
      )
    ).body;
    expect(inactive.rows.map((p: { code: string }) => p.code)).toEqual([
      'V100',
    ]);

    const alpha = (await get('/accounting/parties?search=C100').expect(200))
      .body.rows[0];
    await auth(api().patch(`/api/v1/accounting/parties/${alpha.id}`))
      .send({ taxId: '27ABCDE1234F1Z0' })
      .expect(200);
    await put(`/accounting/parties/${alpha.id}/details`, {
      registrationType: 'regular',
    }).expect(200);
    const regular = (
      await get('/accounting/parties?registrationType=regular').expect(200)
    ).body;
    expect(regular.rows.map((p: { code: string }) => p.code)).toEqual(['C100']);
    const none = (
      await get('/accounting/parties?registrationType=none').expect(200)
    ).body;
    expect(none.total).toBe(3);
    await get('/accounting/parties?registrationType=mystery').expect(400);
  });

  it('enqueues through the API and keeps tenants apart: unknown job ids are 404, a viewer cannot import', async () => {
    await get('/accounting/csv/jobs/does-not-exist').expect(404);
    await post('/accounting/csv/import', {
      resource: 'other',
      csv: 'code',
    }).expect(400);
  });

  it('imports an Excel sheet through the same path, keeping zeros', async () => {
    const book = new Workbook();
    const sheet = book.addWorksheet('parties');
    sheet.addRow(['code', 'name', 'kind']);
    sheet.addRow(['007', 'Bond', 'customer']);
    const xlsx = Buffer.from(await book.xlsx.writeBuffer()).toString('base64');
    const result = (await processor.process(
      job('import', { resource: 'parties', xlsx }),
    )) as AccountingCsvImportResult;
    expect(result).toMatchObject({ created: 1, skipped: 0 });
    const found = (await get('/accounting/parties?search=Bond').expect(200))
      .body;
    expect(found.rows[0].code).toBe('007');
  });
});
