import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PdfService } from '../src/core/pdf';
import { AccountingCsvProcessor } from '../src/modules/accounting/jobs/accounting-csv.processor';
import type { AccountingCsvExportResult } from '../src/modules/accounting/jobs/accounting-csv.types';
import { ReportExportService } from '../src/modules/accounting/report-export.service';
import { createTestApp } from './utils/test-app';
import {
  provisionTestTenant,
  teardownTestTenant,
  type TestTenant,
} from './utils/test-db';

describe('Accounting report exports (e2e)', () => {
  let app: INestApplication<App>;
  let tenant: TestTenant;
  let token: string;
  let processor: AccountingCsvProcessor;
  let cashLedger: string;
  const files = new Map<string, Buffer>();
  const api = () => request(app.getHttpServer());
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  const post = (url: string, body: object = {}) =>
    auth(api().post(`/api/v1${url}`)).send(body);

  const run = async (
    resource: string,
    query: object = {},
    format = 'csv',
    userId = '00000000-0000-4000-8000-000000000001',
    allBranches = true,
  ) => {
    const result = (await processor.process({
      name: 'export',
      id: '1',
      data: {
        tenant: {
          tenantId: tenant.tenantId,
          tenantSlug: tenant.slug,
          schemaName: tenant.schemaName,
          userId,
          allBranches,
        },
        resource,
        query,
        format,
      },
      updateProgress: jest.fn(),
    } as never)) as AccountingCsvExportResult;
    return { ...result, content: files.get(result.key)! };
  };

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
    const types = (await auth(api().get('/api/v1/accounting/voucher-types')))
      .body.rows as Array<{ id: string; code: string }>;
    const ledgers = (
      await auth(api().get('/api/v1/accounting/ledgers?search=SYS-&limit=50'))
    ).body.rows as Array<{ id: string; code: string }>;
    cashLedger = ledgers.find((l) => l.code === 'SYS-SUSPENSE')!.id;
    await post('/accounting/vouchers', {
      voucherTypeId: types.find((t) => t.code === 'JV')!.id,
      voucherDate: '2026-06-01',
      currency: 'INR',
      narration: '=HYPERLINK("x")',
      idempotencyKey: randomUUID(),
      lines: [
        { ledgerId: cashLedger, side: 'debit', minor: '12345' },
        {
          ledgerId: ledgers.find((l) => l.code === 'SYS-ROUND-OFF')!.id,
          side: 'credit',
          minor: '12345',
        },
      ],
    }).expect(201);
    const storage = {
      uploadFile: (a: { path: string; content: Buffer }) => {
        files.set(a.path, a.content);
        return Promise.resolve({ key: a.path });
      },
    };
    const none = {} as never;
    processor = new AccountingCsvProcessor(
      none,
      none,
      storage as never,
      none,
      none,
      none,
      none,
      none,
      none,
      app.get(ReportExportService, { strict: false }),
      app.get(PdfService, { strict: false }),
    );
  });
  afterAll(async () => {
    await teardownTestTenant(tenant);
    await app.close();
  });

  const resources: Array<[string, object]> = [
    ['day-book', {}],
    ['trial-balance', {}],
    ['profit-loss', {}],
    ['balance-sheet', {}],
    ['cash-flow', {}],
    ['ageing', {}],
    ['bills', {}],
    ['register-sales', {}],
    ['register-purchase', {}],
    ['receivables', {}],
    ['payables', {}],
    ['receivable-bills', {}],
    ['payable-bills', { compareTo: '2026-01-31' }],
  ];

  it.each(resources)(
    'writes %s as CSV, Excel and PDF',
    async (resource, query) => {
      const csv = await run(resource, query);
      expect(csv.fileName).toMatch(/\.csv$/);
      const xlsx = await run(resource, query, 'xlsx');
      expect(xlsx.content.subarray(0, 2).toString()).toBe('PK');
      const pdf = await run(resource, query, 'pdf');
      expect(pdf.content.subarray(0, 5).toString()).toBe('%PDF-');
    },
  );

  it('writes a ledger with decimal money, and defuses formulas', async () => {
    const text = (await run('ledger', { ledgerId: cashLedger })).content
      .toString('utf8')
      .split('\r\n');
    expect(text[1]).toContain('Opening balance');
    expect(text[2]).toContain('123.45');
    expect(text[2]).toContain("'=HYPERLINK");
  });

  it('exports only the ledger lines the screen filters leave', async () => {
    const lines = async (query: Record<string, unknown>) =>
      (await run('ledger', { ledgerId: cashLedger, ...query })).content
        .toString('utf8')
        .split(/\r?\n/)
        .filter((l) => l.includes('123.45') && !l.includes('Closing balance'));
    expect((await lines({})).length).toBeGreaterThan(0);
    // The only postings here are debits to cash.
    expect(await lines({ side: 'credit' })).toEqual([]);
    expect(await lines({ find: 'no-such-number' })).toEqual([]);
    const file = await run('ledger', { ledgerId: cashLedger, side: 'debit' });
    expect(file.content.toString('utf8')).toContain('Listed lines');
  });

  it('keeps a branch-limited requester to their branches', async () => {
    const branch = (
      await post('/org/branches', { code: 'X', name: 'X' }).expect(201)
    ).body.id as string;
    const email = `limited-${tenant.slug}@e2e.test`;
    const password = 'E2eUserPassw0rd!';
    await post('/auth/users', { email, role: 'member', password }).expect(201);
    const access = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    const claims = JSON.parse(
      Buffer.from(access.split('.')[1], 'base64url').toString(),
    ) as { sub: string };
    await auth(api().put(`/api/v1/org/users/${claims.sub}/branches`))
      .send({ branchIds: [branch] })
      .expect(200);
    const csv = await run('day-book', {}, 'csv', claims.sub, false);
    expect(csv.content.toString('utf8')).not.toContain('123.45');
  });

  it('shows an export job only to the person who queued it', async () => {
    const queued = (
      await post('/accounting/csv/export', {
        resource: 'trial-balance',
      }).expect(201)
    ).body as { jobId: string };
    await auth(api().get(`/api/v1/accounting/csv/jobs/${queued.jobId}`)).expect(
      200,
    );

    const email = `other-${tenant.slug}@e2e.test`;
    const password = 'E2eUserPassw0rd!';
    await post('/auth/users', { email, role: 'member', password }).expect(201);
    const other = (
      await api()
        .post('/api/v1/auth/login')
        .set('x-tenant-id', tenant.slug)
        .send({ email, password })
        .expect(201)
    ).body.accessToken as string;
    for (const path of ['', '/download'])
      await api()
        .get(`/api/v1/accounting/csv/jobs/${queued.jobId}${path}`)
        .set('Authorization', `Bearer ${other}`)
        .expect(404);
  });

  it('exports the setup lists and drafts with only the named fields', async () => {
    for (const [resource, heading] of [
      ['voucher-types', 'Code,Name,Kind,Active'],
      ['tax-codes', 'Code,Name,Kind,Rate class,Active'],
      ['bank-accounts', 'Code,Name,Type,Bank,IFSC,Account ends'],
      ['voucher-drafts', 'Date,Type,Status,Narration,Amount'],
    ]) {
      const file = await run(resource);
      expect(file.content.toString('utf8').split(/\r?\n/)[0]).toContain(
        heading,
      );
      await post('/accounting/csv/export', { resource }).expect(201);
    }
  });

  it('accepts a report export request and refuses an unknown format', async () => {
    await post('/accounting/csv/export', {
      resource: 'trial-balance',
      format: 'exe',
    }).expect(400);
  });
});
